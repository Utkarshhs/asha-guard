# AshaGuard: AI-Driven Offline-First Triage & Survival Engine

**AshaGuard** is a rugged, predictive disaster-response platform engineered to protect frontline health workers (ASHAs) during extreme flooding. It solves the "Triple Infrastructure Failure" of disaster zones—total network blackout, inaccessible analog medical records, and zero worker visibility.

By combining offline-first edge computing with time-series machine learning, AshaGuard transforms disaster response from reactive scrambling to predictive, mathematically optimized triage.

---

## The Problem: The Triple Infrastructure Failure
During extreme monsoons or floods, the standard medical infrastructure collapses:
1. **Network Blackout:** Cellular towers go down, rendering standard navigation and sync apps useless.
2. **Analog Bottlenecks:** Paper health registries are ruined or inaccessible.
3. **Worker Vulnerability:** Command Centers lose track of ASHA workers navigating hazardous, flooded zones.

## The Solution: The 5-Pipeline Architecture
AshaGuard is built on a highly modular, multi-layered architecture designed specifically for the realities of the "Dead Zone."

### 1. The Ingestion Engine (n8n Automation)
* **What it does:** Visually automated workflows that trigger every hour to pull environmental data.
* **How it works:** Fetches real-time rainfall, humidity, and elevation data from OpenWeather and Topography APIs, pushing it cleanly into our Supabase data warehouse.

### 2. The Predictive Brain (Flask + Meta Prophet)
* **What it does:** Forecasts flood hazards 48 hours in advance and calculates the safest routes.
* **How it works:** Our Python backend feeds historical rainfall into Meta's **Prophet** time-series model. It compares predicted water volume against village elevation data to assign a **Risk Score** to every road. An **A* Pathfinding Algorithm** then generates a heuristic route that actively avoids rising floodwaters.

### 3. The Data Bridge (Supabase + Firebase Hybrid)
* **Supabase (PostgreSQL):** Acts as the Command Center's global brain, storing complex, relational medical registries (mothers, infants, historical health data).
* **Firebase (Firestore):** Acts as the "Edge Muscle." It handles the **Opportunistic Micro-Sync**, automatically pushing offline-queued data (like SOS pings) to the cloud the millisecond a 2G signal is detected.

### 4. The Rugged Edge (React PWA + Vector Maps)
* **Perfect-Sink Mapping:** We abandoned standard maps for **react-leaflet** and **Mapbox Vector Tiles**. 
* **Offline Caching:** Before entering the field, the Service Worker downloads the exact geographic sector into the browser's `CacheStorage`. The map remains razor-sharp with full street detail, even at 0 bars of signal.
* **Topographic Risk Overlay:** Roads are dynamically colored Red (Hazard) or Green (Safe) based on the Flask prediction model.

### 5. The Shield: Worker Safety & Survival Protocols
* **Solo Safety Mesh:** Uses high-precision satellite GPS (`enableHighAccuracy: true`) to track workers offline. If a worker triggers the **SOS Beacon**, the app bypasses all other functions to queue and fire a distress ping via the Firebase opportunistic sync.
* **Battery-Aware Triage:** If the device battery drops below 20%, the app kills animations, switches to OLED black, and reduces background processes to ensure the worker reaches the highest-risk patient before the phone dies.
* **Inventory-Aware Routing:** The ASHA worker inputs their physical medical kit inventory (e.g., 5 ORS packets left). The algorithm dynamically re-routes them *only* to patients matching their exact remaining supplies.
* **Voice-First Vernacular UI:** Uses offline Text-to-Speech (TTS) to provide hands-free, local-language navigation so workers can keep their phones dry in their pockets.

---

## Key Features

| Feature | Description | Core Technology |
| :--- | :--- | :--- |
| **Data Saver** | Offline patient registry for digitized medical records. | IndexedDB |
| **Predictive Risk Mapping** | 48-hour forward-looking hazard zones. | Flask & Meta Prophet |
| **Solo Safety Mesh** | SOS Beacon that queues pings offline and fires on 2G signal. | Firebase & GPS |
| **Offline Vector Maps** | Sharp, street-level detail without internet connectivity. | Leaflet.js & Mapbox |
| **Persistent Authentication** | Secure login that remains active even offline. | Firebase Auth |

---

## Tech Stack

| Domain | Technologies |
| :--- | :--- |
| **Frontend (The Edge)** | React.js (PWA), IndexedDB, Service Workers, react-leaflet, Mapbox Vector Tiles, Firebase Web SDK |
| **Backend (The Core)** | Python, Flask, Meta Prophet, Supabase (PostgreSQL), n8n |

---

## Getting Started

Follow these instructions to run the AshaGuard backend and frontend environments locally.

### Prerequisites
* Node.js & npm
* Python 3.9+
* Supabase Account & Firebase Project

### 1. Start the Flask AI Engine (Backend)

```bash
cd backend
python -m venv venv
# On macOS/Linux:
source venv/bin/activate
# On Windows:
# venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

### 2. Start the React PWA (Frontend)

```bash
cd frontend
npm install
npm start
```

---

## File Structure

```text
AshaGuard/
├── backend/                         # Pipeline 2: THE BRAIN (Python/Flask)
│   ├── app/
│   │   ├── api/                     # REST Endpoints for PWA & n8n
│   │   ├── ml/                      
│   │   │   ├── prophet_model.py     # Meta Prophet forecasting logic
│   │   │   └── train.py             # Script to re-train/update models
│   │   ├── routing/                 
│   │   │   └── safe_path.py         # A* Heuristic Routing Algorithm
│   │   └── services/                
│   │       ├── firebase_admin.py    # Pushing Safe Routes to Firestore
│   │       └── supabase_client.py   # Pulling medical data from Postgres
│   ├── models/                      # Serialized .pkl files (Trained models)
│   ├── data/                        # CSVs for Elevation & GeoJSON Village maps
│   ├── requirements.txt             # Flask, Prophet, Pandas, etc.
│   └── run.py                       # Backend Entry Point
│
├── frontend/                        # Pipeline 4 & 5: THE EDGE (React PWA)
│   ├── public/
│   │   ├── sw.js                    # Service Worker (Map Tile & Data Caching)
│   │   └── manifest.json            # PWA Metadata for Mobile Install
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/                # Persistent Login (Firebase Auth)
│   │   │   ├── registry/            # Data Saver (Offline Patient Intake)
│   │   │   ├── safety/              # SOS Beacon & Solo Safety Mesh UI
│   │   │   └── map/                 # Leaflet Map & GPS Logic
│   │   ├── services/                
│   │   │   ├── offline_store.ts     # IndexedDB / LocalStorage Logic
│   │   │   └── sync_manager.ts      # Conflict resolution for micro-sync
│   │   ├── hooks/                   # useGPS(), useNetworkStatus()
│   │   └── App.js                   # Main Entry & Routing
│   └── package.json
│
├── n8n/                             # Pipeline 1: THE SENSORS (Ingestion)
│   ├── workflows/                   # .json exports for Weather & Topo triggers
│   └── scripts/                     # Custom JS for raw API data cleaning
│
├── docs/                            # Presentation & Architecture
│   ├── diagrams/                    # System flowcharts & PDF schematics
│   └── pitch/                       # Hackathon Slide Deck
│
├── .env.example                     # Template for API Keys (DO NOT COMMIT SECRETS)
├── .gitignore                       # Ignores node_modules, venv, .env
└── README.md                        # Final Unified Project Documentation
```

---

## System Flow Diagram

```text
+-----------------------------------------------------------------------------+
|                            EXTERNAL DATA SOURCES                            |
|  [OpenWeather API]      [Topography/Elevation API]      [Sentinel-1 Radar]  |
+-----------------------------------------------------------------------------+
                                      |
                                      | (Hourly Cron Trigger)
                                      v
+-----------------------------------------------------------------------------+
|                      PIPELINE 1: INGESTION (n8n)                            |
|  - Automates API calls.                                                     |
|  - Cleans JSON data and routes it to the data warehouse.                    |
+-----------------------------------------------------------------------------+
                                      |
                                      | (Writes structured data)
                                      v
+-----------------------------------------------------------------------------+
|           PIPELINE 3 (Part A): THE GLOBAL WAREHOUSE (Supabase/SQL)          |
|  - Relational PostgreSQL Database.                                          |
|  - Stores: Historical Weather, Village Topography, ASHA Health Registries.  |
|  - Use Case: Long-term analytics and Command Center medical records.        |
+-----------------------------------------------------------------------------+
                                      |
                                      | (Flask queries historical data)
                                      v
+-----------------------------------------------------------------------------+
|                 PIPELINE 2: PREDICTIVE BRAIN (Python/Flask)                 |
|  - ML Engine: Meta Prophet (48hr Flood Forecasting).                        |
|  - Optimizer: A* Heuristic Routing (Risk Score = Water Depth + Elevation).  |
|  - Action: Generates the "Safe Routes" and flags "Hazard Zones".            |
+-----------------------------------------------------------------------------+
                                      |
                                      | (Pushes real-time routes)
                                      v
+-----------------------------------------------------------------------------+
|              PIPELINE 3 (Part B): THE EDGE MUSCLE (Firebase)                |
|  - Cloud Firestore (NoSQL).                                                 |
|  - Stores: Active "Safe Routes", Real-time SOS Pings, Peer GPS Locations.   |
|  - Use Case: High-speed, real-time sync for devices entering/leaving Wi-Fi. |
+-----------------------------------------------------------------------------+
                                      ^
                                      |  OPPORTUNISTIC MICRO-SYNC 
                                      |  (Syncs instantly when 2G is found)
                                      v
+-----------------------------------------------------------------------------+
|                 PIPELINE 4 & 5: THE RUGGED EDGE (React PWA)                 |
|                                                                             |
|  [ Local Storage Layer ]               [ Navigation & Safety Layer ]        |
|  - IndexedDB (Data Cache)              - Leaflet + Mapbox Vector Tiles      |
|  - Service Workers (Map Cache)         - Native Satellite GPS Tracking      |
|                                        - Solo Safety Mesh (SOS Beacon)      |
+-----------------------------------------------------------------------------+
```
