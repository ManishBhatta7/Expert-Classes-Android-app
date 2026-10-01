package com.example.expertclasses.ui.auth

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.expertclasses.R
import com.example.expertclasses.theme.*

@Composable
fun LoginScreen(
    state: AuthState,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onNameChange: (String) -> Unit,
    onPhoneChange: (String) -> Unit,
    onOtpCodeChange: (String) -> Unit,
    onLoginModeChange: (String) -> Unit,
    onLoginClick: () -> Unit,
    onSendOtpClick: (android.app.Activity) -> Unit,
    onVerifyOtpClick: () -> Unit,
    onForgotPasswordClick: () -> Unit,
    onSkipLogin: () -> Unit = {},
) {
    var passwordVisible by remember { mutableStateOf(false) }
    var animationVisible by remember { mutableStateOf(false) }
    val focusManager = LocalFocusManager.current
    val context = LocalContext.current

    LaunchedEffect(Unit) { animationVisible = true }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(DeepBlue, DeepBlueDark)
                )
            )
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(modifier = Modifier.height(48.dp))

            // Logo + Branding
            AnimatedVisibility(
                visible = animationVisible,
                enter = fadeIn() + slideInVertically { -it / 2 },
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Image(
                        painter = painterResource(id = R.drawable.app_logo),
                        contentDescription = "Expert Classes Logo",
                        modifier = Modifier.size(120.dp),
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "Expert Classes",
                        style = MaterialTheme.typography.headlineLarge,
                        color = White,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "Rourkela",
                        style = MaterialTheme.typography.titleLarge,
                        color = VibrantOrange,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Learn Today. Lead Tomorrow",
                        style = MaterialTheme.typography.bodyMedium,
                        color = White.copy(alpha = 0.7f),
                        fontWeight = FontWeight.Light,
                    )
                }
            }

            Spacer(modifier = Modifier.height(48.dp))

            // Login Card
            AnimatedVisibility(
                visible = animationVisible,
                enter = fadeIn() + slideInVertically { it / 3 },
            ) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 8.dp),
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            text = "Welcome Back",
                            style = MaterialTheme.typography.headlineSmall,
                            color = DeepBlue,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            text = "Sign in to continue learning",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MediumGray,
                            modifier = Modifier.padding(top = 4.dp, bottom = 16.dp),
                        )

                        // Mode Selector Tabs
                        TabRow(
                            selectedTabIndex = if (state.loginMode == "email") 0 else 1,
                            modifier = Modifier.fillMaxWidth().padding(bottom = 24.dp),
                            containerColor = White,
                            contentColor = DeepBlue,
                            indicator = { tabPositions ->
                                TabRowDefaults.SecondaryIndicator(
                                    Modifier.tabIndicatorOffset(tabPositions[if (state.loginMode == "email") 0 else 1]),
                                    color = VibrantOrange
                                )
                            }
                        ) {
                            Tab(
                                selected = state.loginMode == "email",
                                onClick = { onLoginModeChange("email") },
                                text = { Text("Email Login", fontWeight = FontWeight.Bold, color = DeepBlue) }
                            )
                            Tab(
                                selected = state.loginMode == "phone",
                                onClick = { onLoginModeChange("phone") },
                                text = { Text("Mobile Login", fontWeight = FontWeight.Bold, color = DeepBlue) }
                            )
                        }

                        if (state.loginMode == "email") {
                            // Email field
                            OutlinedTextField(
                                value = state.email,
                                onValueChange = onEmailChange,
                                label = { Text("Email address") },
                                leadingIcon = {
                                    Icon(Icons.Filled.Email, contentDescription = null, tint = DeepBlue)
                                },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(16.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = DeepBlue,
                                    unfocusedBorderColor = LightGray,
                                    cursorColor = DeepBlue,
                                    focusedTextColor = Color.Black,
                                    unfocusedTextColor = Color.Black,
                                ),
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Next,
                                ),
                                keyboardActions = KeyboardActions(
                                    onNext = { focusManager.moveFocus(FocusDirection.Down) }
                                ),
                                singleLine = true,
                            )

                            Spacer(modifier = Modifier.height(16.dp))

                            // Password field
                            OutlinedTextField(
                                value = state.password,
                                onValueChange = onPasswordChange,
                                label = { Text("Password") },
                                leadingIcon = {
                                    Icon(Icons.Filled.Lock, contentDescription = null, tint = DeepBlue)
                                },
                                trailingIcon = {
                                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                        Icon(
                                            if (passwordVisible) Icons.Filled.Visibility
                                            else Icons.Filled.VisibilityOff,
                                            contentDescription = "Toggle password",
                                            tint = MediumGray,
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(16.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = DeepBlue,
                                    unfocusedBorderColor = LightGray,
                                    cursorColor = DeepBlue,
                                    focusedTextColor = Color.Black,
                                    unfocusedTextColor = Color.Black,
                                ),
                                visualTransformation = if (passwordVisible) VisualTransformation.None
                                else PasswordVisualTransformation(),
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Password,
                                    imeAction = ImeAction.Done,
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = { onLoginClick() }
                                ),
                                singleLine = true,
                            )

                            // Error message
                            if (state.errorMessage != null) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = state.errorMessage,
                                    color = ErrorRed,
                                    style = MaterialTheme.typography.bodySmall,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                            // Forgot password
                            TextButton(
                                onClick = onForgotPasswordClick,
                                modifier = Modifier.align(Alignment.End),
                            ) {
                                Text(
                                    text = "Forgot Password?",
                                    color = VibrantOrange,
                                    style = MaterialTheme.typography.labelLarge,
                                )
                            }

                            Spacer(modifier = Modifier.height(8.dp))

                            // Sign In Button
                            Button(
                                onClick = onLoginClick,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(56.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = VibrantOrange,
                                    contentColor = White,
                                ),
                                enabled = !state.isLoading,
                            ) {
                                if (state.isLoading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(24.dp),
                                        color = White,
                                        strokeWidth = 2.dp,
                                    )
                                } else {
                                    Text(
                                        text = "Sign In",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        } else {
                            val activity = context as android.app.Activity
                            
                            // Mobile Name Field (if OTP not sent)
                            if (!state.isOtpSent) {
                                OutlinedTextField(
                                    value = state.name,
                                    onValueChange = onNameChange,
                                    label = { Text("Your Full Name") },
                                    leadingIcon = {
                                        Icon(Icons.Filled.Person, contentDescription = null, tint = DeepBlue)
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(16.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = DeepBlue,
                                        unfocusedBorderColor = LightGray,
                                        cursorColor = DeepBlue,
                                        focusedTextColor = Color.Black,
                                        unfocusedTextColor = Color.Black,
                                    ),
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Text,
                                        imeAction = ImeAction.Next,
                                    ),
                                    keyboardActions = KeyboardActions(
                                        onNext = { focusManager.moveFocus(FocusDirection.Down) }
                                    ),
                                    singleLine = true,
                                    enabled = !state.isLoading
                                )
                                Spacer(modifier = Modifier.height(16.dp))
                            }

                            // Mobile Number Field
                            OutlinedTextField(
                                value = state.phone,
                                onValueChange = onPhoneChange,
                                label = { Text("Mobile number") },
                                leadingIcon = {
                                    Icon(Icons.Filled.Phone, contentDescription = null, tint = DeepBlue)
                                },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(16.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = DeepBlue,
                                    unfocusedBorderColor = LightGray,
                                    cursorColor = DeepBlue,
                                    focusedTextColor = Color.Black,
                                    unfocusedTextColor = Color.Black,
                                ),
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Phone,
                                    imeAction = if (state.isOtpSent) ImeAction.Next else ImeAction.Done,
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = { if (!state.isOtpSent) onSendOtpClick(activity) }
                                ),
                                singleLine = true,
                                enabled = !state.isOtpSent && !state.isLoading
                            )

                            if (state.isOtpSent) {
                                Spacer(modifier = Modifier.height(16.dp))

                                // OTP Field
                                OutlinedTextField(
                                    value = state.otpCode,
                                    onValueChange = onOtpCodeChange,
                                    label = { Text("6-Digit OTP Code") },
                                    leadingIcon = {
                                        Icon(Icons.Filled.Lock, contentDescription = null, tint = DeepBlue)
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(16.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = DeepBlue,
                                        unfocusedBorderColor = LightGray,
                                        cursorColor = DeepBlue,
                                        focusedTextColor = Color.Black,
                                        unfocusedTextColor = Color.Black,
                                    ),
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Number,
                                        imeAction = ImeAction.Done,
                                    ),
                                    keyboardActions = KeyboardActions(
                                        onDone = { onVerifyOtpClick() }
                                    ),
                                    singleLine = true,
                                )

                                Spacer(modifier = Modifier.height(8.dp))

                                // Resend option
                                TextButton(
                                    onClick = { onSendOtpClick(activity) },
                                    modifier = Modifier.align(Alignment.End),
                                ) {
                                    Text(
                                        text = "Resend OTP?",
                                        color = VibrantOrange,
                                        style = MaterialTheme.typography.labelLarge,
                                    )
                                }
                            }

                            // Error message
                            if (state.errorMessage != null) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = state.errorMessage,
                                    color = ErrorRed,
                                    style = MaterialTheme.typography.bodySmall,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }

                            Spacer(modifier = Modifier.height(24.dp))

                            // Action Button
                            Button(
                                onClick = {
                                    if (state.isOtpSent) {
                                        onVerifyOtpClick()
                                    } else {
                                        onSendOtpClick(activity)
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(56.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = VibrantOrange,
                                    contentColor = White,
                                ),
                                enabled = !state.isLoading,
                            ) {
                                if (state.isLoading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(24.dp),
                                        color = White,
                                        strokeWidth = 2.dp,
                                    )
                                } else {
                                    Text(
                                        text = if (state.isOtpSent) "Verify & Sign In" else "Send OTP",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            Text(
                text = "Contact your teacher for login credentials",
                style = MaterialTheme.typography.bodySmall,
                color = White.copy(alpha = 0.5f),
                textAlign = TextAlign.Center,
            )

            if (com.example.expertclasses.BuildConfig.DEBUG) {
                Spacer(modifier = Modifier.height(16.dp))
                OutlinedButton(
                    onClick = onSkipLogin,
                    modifier = Modifier.fillMaxWidth(0.85f),
                    colors = ButtonDefaults.outlinedButtonColors(
                        contentColor = White
                    ),
                    border = BorderStroke(1.dp, VibrantOrange),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Build,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                        tint = VibrantOrange
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "⚡ Skip Login (Dev Mode)",
                        fontWeight = FontWeight.SemiBold,
                        color = White
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
