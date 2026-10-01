package com.example.expertclasses.ui.tabs

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.expertclasses.data.model.Flashcard
import com.example.expertclasses.data.model.FlashcardProgress
import com.example.expertclasses.data.model.Formula
import com.example.expertclasses.data.model.StarredQuestion
import com.example.expertclasses.data.repository.FirestoreRepository
import com.example.expertclasses.data.repository.FormulaData
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

data class RevisionUiState(
    val allCards: List<Flashcard> = emptyList(),
    val dueCards: List<Flashcard> = emptyList(),
    val progressMap: Map<String, FlashcardProgress> = emptyMap(),
    val subjects: List<String> = listOf("All"),
    val selectedSubject: String = "All",
    val currentIndex: Int = 0,
    val isFlipped: Boolean = false,
    val reviewedCountToday: Int = 0,
    val isSessionCompleted: Boolean = false,
    val isLoading: Boolean = true
)

private data class SessionState(
    val selectedSubject: String = "All",
    val currentIndex: Int = 0,
    val isFlipped: Boolean = false,
    val reviewedTodayCount: Int = 0,
    val extraQueue: List<Flashcard> = emptyList()
)

class RevisionViewModel(
    private val repository: FirestoreRepository = FirestoreRepository()
) : ViewModel() {

    private val userId: String
        get() = Firebase.auth.currentUser?.uid ?: ""

    private val selectedSubjectFlow = MutableStateFlow("All")
    private val currentIndexFlow = MutableStateFlow(0)
    private val isFlippedFlow = MutableStateFlow(false)
    private val reviewedTodayCountFlow = MutableStateFlow(0)
    private val extraQueueFlow = MutableStateFlow<List<Flashcard>>(emptyList())

    private val sessionFlow = combine(
        selectedSubjectFlow,
        currentIndexFlow,
        isFlippedFlow,
        reviewedTodayCountFlow,
        extraQueueFlow
    ) { subj, idx, flip, count, queue ->
        SessionState(
            selectedSubject = subj,
            currentIndex = idx,
            isFlipped = flip,
            reviewedTodayCount = count,
            extraQueue = queue
        )
    }

    val uiState: StateFlow<RevisionUiState> = combine(
        repository.getFlashcards(),
        repository.getMistakeFlashcards(userId),
        repository.getFlashcardProgress(userId),
        sessionFlow
    ) { rawCards, mistakeCards, progressList, session ->

        val allUniqueCards = (rawCards + mistakeCards).distinctBy { it.id.ifBlank { it.front } }
        val progressMap = progressList.associateBy { it.cardId }

        val now = System.currentTimeMillis()

        // Extract available subjects
        val subjectsList = mutableListOf("All")
        val hasMistakes = allUniqueCards.any { it.createdBy == "mistake_bank" }
        if (hasMistakes) {
            subjectsList.add("⚠️ Mistake Bank")
        }
        val extractedSubjects = allUniqueCards.mapNotNull { it.subject.trim().takeIf { s -> s.isNotBlank() } }.distinct()
        subjectsList.addAll(extractedSubjects.sorted())

        // Filter cards by subject or Mistake Bank
        val subjectFilteredCards = when (session.selectedSubject) {
            "All" -> allUniqueCards
            "⚠️ Mistake Bank" -> allUniqueCards.filter { it.createdBy == "mistake_bank" }
            else -> allUniqueCards.filter { it.subject.equals(session.selectedSubject, ignoreCase = true) }
        }

        // Determine which cards are due for review (unreviewed or due before now)
        val initialDue = subjectFilteredCards.filter { card ->
            val p = progressMap[card.id]
            p == null || p.nextReviewAt <= now
        }

        // Combined due list includes any cards re-queued during this session
        val dueCards = (initialDue + session.extraQueue).distinctBy { it.id.ifBlank { it.front } }

        val safeIndex = if (dueCards.isEmpty()) 0 else session.currentIndex.coerceIn(0, dueCards.size - 1)
        val isCompleted = dueCards.isEmpty() && allUniqueCards.isNotEmpty()

        RevisionUiState(
            allCards = subjectFilteredCards,
            dueCards = dueCards,
            progressMap = progressMap,
            subjects = subjectsList.distinct(),
            selectedSubject = session.selectedSubject,
            currentIndex = safeIndex,
            isFlipped = session.isFlipped,
            reviewedCountToday = session.reviewedTodayCount,
            isSessionCompleted = isCompleted || (dueCards.isNotEmpty() && session.currentIndex >= dueCards.size),
            isLoading = false
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = RevisionUiState()
    )

    fun flipCard() {
        isFlippedFlow.value = !isFlippedFlow.value
    }

    fun selectSubject(subject: String) {
        selectedSubjectFlow.value = subject
        currentIndexFlow.value = 0
        isFlippedFlow.value = false
        extraQueueFlow.value = emptyList()
    }

    fun restartSession() {
        currentIndexFlow.value = 0
        isFlippedFlow.value = false
        extraQueueFlow.value = emptyList()
    }

    /**
     * Rate a flashcard using SM-2 (SuperMemo-2) spaced repetition algorithm:
     * - quality: 1 = Again, 3 = Hard, 4 = Good, 5 = Easy
     */
    fun rateCard(card: Flashcard, quality: Int) {
        val uid = userId
        val currentProgress = uiState.value.progressMap[card.id] ?: FlashcardProgress(cardId = card.id)
        val oldRepetitions = currentProgress.repetitions
        val oldInterval = currentProgress.interval.coerceAtLeast(1)
        val oldEase = currentProgress.easeFactor.coerceAtLeast(1.3)

        val newRepetitions: Int
        val newInterval: Int

        if (quality < 3) {
            // Again: Reset repetitions, review again tomorrow (or immediate re-queue)
            newRepetitions = 0
            newInterval = 1
            // Re-queue card to end of current study session
            extraQueueFlow.value = extraQueueFlow.value + card
        } else {
            newRepetitions = oldRepetitions + 1
            newInterval = when (oldRepetitions) {
                0 -> 1
                1 -> 6
                else -> (oldInterval * oldEase).roundToInt().coerceAtLeast(1)
            }
        }

        // SM-2 Ease Factor formula: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
        val qDiff = 5 - quality
        var newEase = oldEase + (0.1 - qDiff * (0.08 + qDiff * 0.02))
        if (newEase < 1.3) newEase = 1.3

        val nextReviewAt = System.currentTimeMillis() + (newInterval.toLong() * 86_400_000L)

        val updatedProgress = currentProgress.copy(
            cardId = card.id,
            repetitions = newRepetitions,
            interval = newInterval,
            easeFactor = newEase,
            nextReviewAt = nextReviewAt,
            lastReviewedAt = System.currentTimeMillis()
        )

        // Save progress to Firestore
        if (uid.isNotBlank() && card.id.isNotBlank()) {
            viewModelScope.launch {
                try {
                    repository.updateFlashcardProgress(uid, updatedProgress)
                } catch (e: Exception) {
                    // Fail silently or handle offline
                }
            }
        }

        reviewedTodayCountFlow.value += 1
        isFlippedFlow.value = false
        currentIndexFlow.value += 1
    }

    val starredQuestions: StateFlow<List<StarredQuestion>> = repository.getStarredQuestions(userId)
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    fun unstarQuestion(questionId: String) {
        viewModelScope.launch {
            repository.unstarQuestion(userId, questionId)
        }
    }

    val formulas: StateFlow<List<Formula>> = repository.getFormulas()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = FormulaData.curatedFormulas
        )

    private val _pinnedFormulaIds = MutableStateFlow<Set<String>>(emptySet())
    val pinnedFormulaIds: StateFlow<Set<String>> = _pinnedFormulaIds.asStateFlow()

    init {
        loadPinnedFormulas()
    }

    private fun loadPinnedFormulas() {
        val pinned = repository.getPinnedFormulaIds(userId)
        _pinnedFormulaIds.value = pinned
    }

    fun togglePinFormula(formula: Formula) {
        val current = _pinnedFormulaIds.value
        val isCurrentlyPinned = current.contains(formula.id)
        if (isCurrentlyPinned) {
            _pinnedFormulaIds.value = current - formula.id
            repository.unpinFormula(userId, formula.id)
        } else {
            _pinnedFormulaIds.value = current + formula.id
            repository.pinFormula(userId, formula.id)
        }
    }
}
