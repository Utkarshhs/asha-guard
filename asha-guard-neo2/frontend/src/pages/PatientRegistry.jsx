import React, { useState, useEffect } from 'react';
import { useOffline } from '../contexts/OfflineContext';
import { useLocation } from '../contexts/LocationContext';
import { 
  Users, 
  Plus, 
  Search, 
  Filter, 
  Download, 
  Upload,
  AlertTriangle,
  CheckCircle,
  Activity,
  BrainCircuit
} from 'lucide-react';
import { MOCK_PATIENTS } from '../services/mockData';

const PatientRegistry = () => {
  const { addToSyncQueue, isOnline, cachePatientData } = useOffline();
  const { currentPosition } = useLocation();
  
  const [patients, setPatients] = useState([]);
  const [filteredPatients, setFilteredPatients] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filterPriority, setFilterPriority] = useState('all');
  const [evaluatingML, setEvaluatingML] = useState(false);
  const [mlConfidence, setMlConfidence] = useState(null);
  
  const [newPatient, setNewPatient] = useState({
    name: '',
    age: '',
    gender: '',
    phone: '',
    address: '',
    priority: 'medium',
    heart_rate: '',
    spo2: '',
    symptom_severity: '',
    medical_needs: [],
    notes: ''
  });

  useEffect(() => {
    loadPatients();
  }, []);

  useEffect(() => {
    filterPatients();
  }, [patients, searchTerm, filterPriority]);

  const loadPatients = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/patients').catch(() => null);
      
      if (response && response.ok) {
        const data = await response.json();
        setPatients(data);
      } else {
        // Load from mock data if API is down
        setPatients(MOCK_PATIENTS);
      }
    } catch (error) {
      console.error('Failed to load patients:', error);
      // Load from mock data if API is down
      setPatients(MOCK_PATIENTS);
    } finally {
      setLoading(false);
    }
  };

  const getCachedPatients = async () => {
    // This would use IndexedDB through the offline context
    return [];
  };

  const filterPatients = () => {
    let filtered = patients;

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(patient => 
        patient.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        patient.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
        patient.phone.includes(searchTerm)
      );
    }

    // Filter by priority
    if (filterPriority !== 'all') {
      filtered = filtered.filter(patient => patient.priority === filterPriority);
    }

    setFilteredPatients(filtered);
  };

  const handleAddPatient = async (e) => {
    e.preventDefault();
    
    if (!currentPosition) {
      alert('Location not available. Please enable GPS.');
      return;
    }

    const patientData = {
      ...newPatient,
      id: Date.now().toString(),
      latitude: currentPosition.latitude,
      longitude: currentPosition.longitude,
      created_at: new Date().toISOString(),
      status: 'active'
    };

    try {
      if (isOnline) {
        const response = await fetch('/api/patients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patientData)
        });

        if (response.ok) {
          const savedPatient = await response.json();
          setPatients([...patients, savedPatient]);
          await cachePatientData(savedPatient);
          resetForm();
          setShowAddForm(false);
        } else {
          throw new Error('Failed to save patient');
        }
      } else {
        // Queue for sync when online
        await addToSyncQueue({
          endpoint: '/api/patients',
          method: 'POST',
          data: patientData,
          type: 'patient_create'
        });
        
        // Add to local cache
        await cachePatientData(patientData);
        setPatients([...patients, patientData]);
        resetForm();
        setShowAddForm(false);
      }
    } catch (error) {
      console.error('Failed to add patient:', error);
      alert('Failed to add patient. Please try again.');
    }
  };

  const handleUpdatePatient = async (patientId, updates) => {
    try {
      if (isOnline) {
        const response = await fetch(`/api/patients/${patientId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates)
        });

        if (response.ok) {
          const updatedPatient = await response.json();
          setPatients(patients.map(p => p.id === patientId ? updatedPatient : p));
          await cachePatientData(updatedPatient);
        }
      } else {
        // Queue for sync
        await addToSyncQueue({
          endpoint: `/api/patients/${patientId}`,
          method: 'PUT',
          data: updates,
          type: 'patient_update'
        });
        
        // Update local cache
        const updatedPatient = { ...patients.find(p => p.id === patientId), ...updates };
        setPatients(patients.map(p => p.id === patientId ? updatedPatient : p));
        await cachePatientData(updatedPatient);
      }
    } catch (error) {
      console.error('Failed to update patient:', error);
      alert('Failed to update patient. Please try again.');
    }
  };

  const resetForm = () => {
    setNewPatient({
      name: '',
      age: '',
      gender: '',
      phone: '',
      address: '',
      priority: 'medium',
      heart_rate: '',
      spo2: '',
      symptom_severity: '',
      medical_needs: [],
      notes: ''
    });
    setMlConfidence(null);
  };

  const evaluateTriageWithAI = async () => {
    if (!newPatient.age || !newPatient.heart_rate || !newPatient.spo2 || !newPatient.symptom_severity) {
      alert("Please fill out Age, Heart Rate, SpO2, and Symptom Severity to use AI Evaluation.");
      return;
    }
    
    setEvaluatingML(true);
    try {
      const response = await fetch('/api/ml/predict-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          age: Number(newPatient.age),
          heart_rate: Number(newPatient.heart_rate),
          spo2: Number(newPatient.spo2),
          symptom_severity: Number(newPatient.symptom_severity)
        })
      });

      if (response.ok) {
        const result = await response.json();
        setNewPatient(prev => ({
          ...prev,
          priority: result.priority.toLowerCase()
        }));
        setMlConfidence(result.confidence);
      } else {
        alert("AI Evaluation failed. Please set priority manually.");
      }
    } catch (error) {
      console.error("ML Error:", error);
      alert("Could not connect to AI Engine.");
    } finally {
      setEvaluatingML(false);
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'critical': return 'text-red-600 bg-red-100';
      case 'high': return 'text-orange-600 bg-orange-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const exportPatients = () => {
    const dataStr = JSON.stringify(filteredPatients, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `patients_${new Date().toISOString().split('T')[0]}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Users className="h-8 w-8 text-blue-600 mr-3" />
              <h1 className="text-xl font-semibold text-gray-900">Patient Registry</h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {!isOnline && (
                <div className="flex items-center text-yellow-600">
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  <span className="text-sm">Offline Mode</span>
                </div>
              )}
              
              <button
                onClick={exportPatients}
                className="flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4 mr-2" />
                Export
              </button>
              
              <button
                onClick={() => setShowAddForm(true)}
                className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Patient
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Search and Filters */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search patients by name, phone, or address..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <Filter className="h-5 w-5 text-gray-400" />
              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Patient List */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No patients found</h3>
            <p className="text-gray-500 mb-4">
              {searchTerm || filterPriority !== 'all' 
                ? 'Try adjusting your search or filters' 
                : 'Get started by adding your first patient'}
            </p>
            {!searchTerm && filterPriority === 'all' && (
              <button
                onClick={() => setShowAddForm(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Add First Patient
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="divide-y divide-gray-200">
              {filteredPatients.map((patient) => (
                <div key={patient.id} className="p-6 hover:bg-gray-50">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3">
                        <h3 className="text-lg font-medium text-gray-900">{patient.name}</h3>
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${getPriorityColor(patient.priority)}`}>
                          {patient.priority.toUpperCase()}
                        </span>
                        {patient.synced === false && (
                          <span className="px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800">
                            PENDING SYNC
                          </span>
                        )}
                      </div>
                      
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                        <div>
                          <span className="text-gray-500">Age:</span>
                          <span className="ml-2 font-medium">{patient.age}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Gender:</span>
                          <span className="ml-2 font-medium">{patient.gender}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Phone:</span>
                          <span className="ml-2 font-medium">{patient.phone}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Last Visit:</span>
                          <span className="ml-2 font-medium">
                            {patient.last_visit ? new Date(patient.last_visit).toLocaleDateString() : 'Never'}
                          </span>
                        </div>
                      </div>
                      
                      <div className="mt-2">
                        <span className="text-gray-500">Address:</span>
                        <span className="ml-2 text-sm">{patient.address}</span>
                      </div>
                      
                      {patient.medical_needs && patient.medical_needs.length > 0 && (
                        <div className="mt-2">
                          <span className="text-gray-500">Medical Needs:</span>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {patient.medical_needs.map((need, index) => (
                              <span key={index} className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">
                                {need}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {patient.notes && (
                        <div className="mt-2">
                          <span className="text-gray-500">Notes:</span>
                          <p className="mt-1 text-sm text-gray-700">{patient.notes}</p>
                        </div>
                      )}
                    </div>
                    
                    <div className="ml-4 flex-shrink-0">
                      <button
                        onClick={() => handleUpdatePatient(patient.id, { 
                          last_visit: new Date().toISOString(),
                          status: 'visited'
                        })}
                        className="flex items-center px-3 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700"
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Mark Visited
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add Patient Modal */}
      {showAddForm && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Add New Patient</h3>
              
              <form onSubmit={handleAddPatient} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Name *</label>
                  <input
                    type="text"
                    required
                    value={newPatient.name}
                    onChange={(e) => setNewPatient({...newPatient, name: e.target.value})}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Age *</label>
                    <input
                      type="number"
                      required
                      value={newPatient.age}
                      onChange={(e) => setNewPatient({...newPatient, age: e.target.value})}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Gender *</label>
                    <select
                      required
                      value={newPatient.gender}
                      onChange={(e) => setNewPatient({...newPatient, gender: e.target.value})}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Phone</label>
                  <input
                    type="tel"
                    value={newPatient.phone}
                    onChange={(e) => setNewPatient({...newPatient, phone: e.target.value})}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Address *</label>
                  <textarea
                    required
                    value={newPatient.address}
                    onChange={(e) => setNewPatient({...newPatient, address: e.target.value})}
                    rows={2}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Vitals & Symptoms (For AI Triage)</label>
                  <div className="mt-1 grid grid-cols-3 gap-4">
                    <div>
                      <input
                        type="number"
                        placeholder="Heart Rate (BPM)"
                        value={newPatient.heart_rate}
                        onChange={(e) => setNewPatient({...newPatient, heart_rate: e.target.value})}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        placeholder="SpO2 (%)"
                        value={newPatient.spo2}
                        onChange={(e) => setNewPatient({...newPatient, spo2: e.target.value})}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Severity (1-10)"
                        value={newPatient.symptom_severity}
                        onChange={(e) => setNewPatient({...newPatient, symptom_severity: e.target.value})}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      />
                    </div>
                  </div>
                  
                  <div className="mt-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={evaluateTriageWithAI}
                      disabled={evaluatingML}
                      className="flex items-center px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-md text-sm font-medium hover:bg-indigo-100 border border-indigo-200 transition-colors"
                    >
                      <BrainCircuit className="h-4 w-4 mr-1.5" />
                      {evaluatingML ? 'Evaluating...' : 'AI Evaluate Triage'}
                    </button>
                    {mlConfidence !== null && (
                      <span className="text-xs text-green-600 font-medium">
                        AI Confidence: {(mlConfidence * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Calculated Priority</label>
                  <select
                    value={newPatient.priority}
                    onChange={(e) => {
                      setNewPatient({...newPatient, priority: e.target.value});
                      setMlConfidence(null); // Reset confidence if manually changed
                    }}
                    className={`mt-1 block w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      mlConfidence ? 'bg-indigo-50 border-indigo-300' : 'border-gray-300'
                    }`}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Medical Needs</label>
                  <input
                    type="text"
                    value={newPatient.medical_needs.join(', ')}
                    onChange={(e) => setNewPatient({...newPatient, medical_needs: e.target.value.split(',').map(s => s.trim()).filter(s => s)})}
                    placeholder="e.g., ORS, Vaccines, Checkup"
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">Notes</label>
                  <textarea
                    value={newPatient.notes}
                    onChange={(e) => setNewPatient({...newPatient, notes: e.target.value})}
                    rows={3}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                
                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      resetForm();
                    }}
                    className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Add Patient
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientRegistry;
