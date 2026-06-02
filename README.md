# 🌍 SmartRoute Optimizer

SmartRoute is a next-generation Vehicle Routing Problem (VRP) solver and logistics engine. Built with the MERN stack, it goes beyond simple A-to-B navigation by offering autonomous decision-making, multi-driver clustering, smart prioritization, and carbon-aware "green" routing.

![SmartRoute Dashboard UI](https://img.shields.io/badge/UI-Glassmorphism-00ff88?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-MERN-blue?style=flat-square)
![Routing](https://img.shields.io/badge/Routing-OSRM-orange?style=flat-square)

### 🚀 [Live Demo - Click Here to Try SmartRoute](https://smartrouteoptimizer.vercel.app)

---

## ✨ Key Features

*   **🤖 Multi-Driver K-Means Clustering:** Got 50 stops and 3 drivers? SmartRoute automatically splits the workload geographically to ensure no overlap and maximum efficiency.
*   **🌱 Carbon-Aware "Green" Routing:** We don't just find the fastest route. By fetching live topographical data via the Open Elevation API, the routing engine actively avoids steep uphill climbs to provide the "Greenest Route"—saving fuel and reducing CO₂ emissions.
*   **⏳ Smart Priority Sorting:** Don't waste time manually ordering stops. The engine automatically structures the timeline based on strict Deadlines and Place Categories (e.g., Hospitals get higher priority than Parks).
*   **🗺️ Interactive Mapping:** Powered by Leaflet, featuring dynamic color-coded driver markers, precise turn-by-turn breakdowns, and comparative statistics.
*   **✨ Premium UI/UX:** A stunning dark mode interface featuring glassmorphism, smooth animations, and a live Dijkstra algorithm canvas background.

---

## 🛠️ Technology Stack

**Frontend:**
*   React (Vite)
*   React Router DOM
*   Leaflet & React-Leaflet
*   Vanilla CSS (Custom tokens, Glassmorphism, animations)

**Backend:**
*   Node.js & Express.js
*   MongoDB (Mongoose)
*   JWT Authentication (Access & Refresh Tokens)

**External APIs:**
*   **OSRM (Open Source Routing Machine):** For exact travel times and distances.
*   **Open-Elevation API:** For fetching precise topographical altitude data for carbon calculations.
*   **OpenStreetMap (Nominatim):** For address geocoding and autocomplete.

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) and [MongoDB](https://www.mongodb.com/) installed on your machine.

### 1. Clone the repository
```bash
git clone https://github.com/your-username/smart-route-optimizer.git
cd smart-route-optimizer
```

### 2. Setup the Backend (Server)
```bash
cd Server
npm install
```
Create a `.env` file in the `Server` directory and add your environment variables:
```env
PORT=3000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```
Start the server:
```bash
npm run dev
```

### 3. Setup the Frontend (Client)
Open a new terminal window:
```bash
cd Client
npm install
npm run dev
```
The application will launch on `http://localhost:5173`.

---

## 🧠 How the Algorithm Works

1. **Clustering (Multi-Driver):** Stops are grouped using a K-Means algorithm to ensure spatial efficiency. Each cluster is then assigned to the nearest driver.
2. **Priority Evaluation:** Each stop receives an urgency score based on upcoming deadlines. If no deadline exists, standard categories (Hospitals, Schools) are heavily weighted over leisure stops.
3. **Route Construction (Greedy Search):** Using OSRM time/distance matrices, the algorithm constructs the route.
4. **Elevation Injection:** For the "Greenest Route", the engine looks ahead at the elevation of the next stop. If a stop requires significant elevation gain, a carbon penalty is applied, allowing the algorithm to intelligently detour to flatter ground.

---
