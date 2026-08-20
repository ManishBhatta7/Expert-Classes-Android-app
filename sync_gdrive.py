import urllib.request
import json
import re
import html
import time
import os

BATCH_ID = "9toWLBObJtK7mzrIJ3p3" # ICSE Class 10 All subjects batch
PROJECT_ID = "expert-classes-rourkela"
PARENT_FOLDER_ID = "1xD1XArdquE7CgNUOLrU6D9RPcwJ9awrj"

def make_request(url, data=None, method="GET"):
    req_data = json.dumps(data).encode("utf-8") if data else None
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0"
    }
    req = urllib.request.Request(url, data=req_data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as res:
            return json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code} - {e.read().decode('utf-8')}")
        raise e
    except Exception as e:
        print(f"Error making request: {e}")
        raise e

def clean_title(title):
    return html.unescape(title.strip())

def get_subfolders():
    url = f"https://drive.google.com/embeddedfolderview?id={PARENT_FOLDER_ID}"
    headers = {'User-Agent': 'Mozilla/5.0'}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req) as res:
        html_content = res.read().decode('utf-8')
        
    pattern = r'href="https://drive\.google\.com/drive/folders/([^/"]+)"[^>]*>.*?<div class="flip-entry-title">([^<]+)</div>'
    matches = re.findall(pattern, html_content, re.DOTALL)
    
    folders = []
    seen = set()
    for fid, name in matches:
        if fid in seen:
            continue
        seen.add(fid)
        folders.append({"id": fid, "name": clean_title(name)})
    return folders

def get_files_in_folder(folder_id, folder_name):
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}"
    headers = {'User-Agent': 'Mozilla/5.0'}
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req) as res:
            html_content = res.read().decode('utf-8')
    except Exception as e:
        print(f"Error reading subfolder {folder_name}: {e}")
        return []
        
    pattern = r'href="https://drive\.google\.com/file/d/([^/"]+)/view\?usp=drive_web"[^>]*>.*?<div class="flip-entry-title">([^<]+)</div>'
    matches = re.findall(pattern, html_content, re.DOTALL)
    
    files = []
    seen = set()
    for fid, name in matches:
        if fid in seen:
            continue
        seen.add(fid)
        files.append({"id": fid, "title": clean_title(name)})
    return files

def clear_old_materials():
    print("Clearing old study materials from database to prepare for sync...")
    query_url = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents:runQuery"
    query_body = {
        "structuredQuery": {
            "from": [{"collectionId": "study"}],
            "where": {
                "fieldFilter": {
                    "field": {"fieldPath": "batchIds"},
                    "op": "ARRAY_CONTAINS",
                    "value": {"stringValue": BATCH_ID}
                }
            }
        }
    }
    
    try:
        res = make_request(query_url, query_body, "POST")
        delete_count = 0
        for result in res:
            if "document" in result:
                doc_name = result["document"]["name"]
                del_url = f"https://firestore.googleapis.com/v1/{doc_name}"
                make_request(del_url, method="DELETE")
                delete_count += 1
        print(f"Cleared {delete_count} old materials.")
    except Exception as e:
        print(f"Cleanup finished: {e}")

def main():
    print("="*60)
    print("      EXPERT CLASSES ROURKELA — GOOGLE DRIVE SYNC")
    print("="*60)
    try:
        # 1. Clean old materials to prevent duplicates
        clear_old_materials()
        
        # 2. Get subfolders
        folders = get_subfolders()
        if not folders:
            print("No subfolders found.")
            return
            
        total_files = 0
        # 3. For each subfolder, upload files
        for f in folders:
            files = get_files_in_folder(f["id"], f["name"])
            if not files:
                continue
                
            print(f"Syncing {len(files)} files for subject folder: '{f['name']}'...")
            for idx, file_item in enumerate(files):
                download_url = f"https://drive.google.com/uc?export=download&id={file_item['id']}"
                create_url = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents/study"
                
                study_body = {
                    "fields": {
                        "title": {"stringValue": file_item["title"]},
                        "url": {"stringValue": download_url},
                        "type": {"stringValue": "pdf"},
                        "subject": {"stringValue": f["name"]},
                        "batchIds": {
                            "arrayValue": {
                                "values": [
                                    {"stringValue": BATCH_ID}
                                ]
                            }
                        }
                    }
                }
                
                try:
                    res = make_request(create_url, study_body, "POST")
                    total_files += 1
                except Exception as e:
                    print(f"  Failed to upload '{file_item['title']}': {e}")
            
            time.sleep(0.2)
            
        print("\n" + "="*60)
        print(f" SUCCESS: Synced {total_files} files under '{BATCH_NAME}' batch!")
        print("="*60)
        
    except Exception as e:
        print(f"\nError during sync: {e}")
    
    import sys
    if "--silent" not in sys.argv:
        input("\nPress Enter to exit...")

if __name__ == "__main__":
    # Fetch BATCH_NAME to display
    try:
        res = make_request(f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents/batches/{BATCH_ID}")
        BATCH_NAME = res["fields"]["name"]["stringValue"]
    except:
        BATCH_NAME = "ICSE Class 10 All subjects batch"
    main()
