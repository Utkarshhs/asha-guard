export const generateMockPatients = (num = 50) => {
  const patients = [];
  const baseLat = 20.2961;
  const baseLon = 85.8245;
  const firstNames = ["Arjun", "Meera", "Rahul", "Priya", "Amit", "Sneha", "Karan", "Pooja", "Vikram", "Neha", "Ravi", "Anjali", "Suresh", "Kavita", "Ramesh", "Deepa", "Sanjay", "Aarti", "Rajesh", "Geeta"];
  const lastNames = ["Mohanty", "Das", "Patra", "Nayak", "Rout", "Sahoo", "Mishra", "Panda", "Behera", "Pradhan", "Samal", "Mahapatra", "Dash", "Tripathy", "Satapathy"];
  const needsPool = ["ORS", "Vaccines", "Checkup", "Bandages", "Insulin", "Antibiotics", "First Aid", "Paracetamol", "Water Purifier Tablets", "Antiseptic"];
  const priorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
  
  // Simple seeded random to keep data consistent across reloads
  let seed = 42;
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  for (let i = 0; i < num; i++) {
    const lat = baseLat + (random() * 0.12 - 0.06);
    const lon = baseLon + (random() * 0.12 - 0.06);
    const name = `${firstNames[Math.floor(random() * firstNames.length)]} ${lastNames[Math.floor(random() * lastNames.length)]}`;
    const priority = priorities[Math.floor(random() * priorities.length)];
    const numNeeds = Math.floor(random() * 3) + 1;
    const medicalNeeds = [];
    for (let j = 0; j < numNeeds; j++) {
      medicalNeeds.push(needsPool[Math.floor(random() * needsPool.length)]);
    }
    
    patients.push({
      id: `P${String(i + 1).padStart(3, '0')}`,
      name: name,
      latitude: parseFloat(lat.toFixed(6)),
      longitude: parseFloat(lon.toFixed(6)),
      address: `Sector ${Math.floor(random() * 15) + 1}, Bhubaneswar Area`,
      priority: priority,
      medical_needs: medicalNeeds,
      offline_status: {
        last_synced: `${Math.floor(random() * 48) + 1} hours ago`,
        battery_level: `${Math.floor(random() * 35) + 5}%`,
        is_trackable_offline: true
      }
    });
  }
  return patients;
};

export const MOCK_PATIENTS = generateMockPatients(50);

export const generateMockWorkers = (num = 15) => {
  const workers = [];
  const baseLat = 20.2961;
  const baseLon = 85.8245;
  const firstNames = ["Sunita", "Reena", "Lata", "Bina", "Sushila", "Mamata", "Pranati", "Sasmita", "Sujata", "Gitanjali"];
  const lastNames = ["Das", "Mohanty", "Pradhan", "Nayak", "Sahoo", "Bhoi", "Behera", "Samal"];
  
  let seed = 123;
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  for (let i = 0; i < num; i++) {
    const lat = baseLat + (random() * 0.12 - 0.06);
    const lon = baseLon + (random() * 0.12 - 0.06);
    const name = `${firstNames[Math.floor(random() * firstNames.length)]} ${lastNames[Math.floor(random() * lastNames.length)]}`;
    
    workers.push({
      id: `W${String(i + 1).padStart(3, '0')}`,
      name: name,
      latitude: parseFloat(lat.toFixed(6)),
      longitude: parseFloat(lon.toFixed(6)),
      status: random() > 0.2 ? 'Active' : 'Offline',
      battery_level: `${Math.floor(random() * 80) + 20}%`
    });
  }
  return workers;
};

export const MOCK_WORKERS = generateMockWorkers(15);
export const MOCK_RISK_ZONES = [
  {
    center: { lat: 20.2900, lon: 85.8200 },
    risk_level: "CRITICAL",
    risk_score: 95
  },
  {
    center: { lat: 20.3000, lon: 85.8300 },
    risk_level: "HIGH",
    risk_score: 75
  },
  {
    center: { lat: 20.2800, lon: 85.8400 },
    risk_level: "HIGH",
    risk_score: 82
  }
];

export const MOCK_FORECAST = {
  forecast_generated: new Date().toISOString(),
  forecast_hours: 360,
  predictions: Array.from({ length: 15 }, (_, i) => ({
    timestamp: new Date(Date.now() + (i + 1) * 24 * 60 * 60 * 1000).toISOString(),
    predicted_rainfall_mm: i >= 10 ? 250 + i : 5,
    flood_probability: i >= 10 ? 0.95 : 0.1,
    risk_level: i >= 10 ? "CRITICAL" : "LOW"
  })),
  risk_level: "CRITICAL"
};
