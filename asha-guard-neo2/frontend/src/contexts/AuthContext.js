import React, { createContext, useContext, useReducer, useEffect } from 'react';
import toast from 'react-hot-toast';

// Mock Firebase functions
const auth = {};
const signInWithPhoneNumber = async () => ({ confirm: async () => ({ user: { uid: 'mock-user-123', phoneNumber: '+1234567890' } }) });
const RecaptchaVerifier = class { constructor() {} };
const onAuthStateChanged = (auth, callback) => { callback({ uid: 'mock-user-123', phoneNumber: '+1234567890' }); return () => {}; };
const signOut = async () => {};

// Initial state
const initialState = {
  user: null,
  loading: true,
  isAuthenticated: false,
  error: null,
};

// Action types
const AUTH_ACTIONS = {
  SET_LOADING: 'SET_LOADING',
  SET_USER: 'SET_USER',
  SET_ERROR: 'SET_ERROR',
  CLEAR_ERROR: 'CLEAR_ERROR',
  LOGOUT: 'LOGOUT',
};

// Reducer
const authReducer = (state, action) => {
  switch (action.type) {
    case AUTH_ACTIONS.SET_LOADING:
      return {
        ...state,
        loading: action.payload,
      };
    case AUTH_ACTIONS.SET_USER:
      return {
        ...state,
        user: action.payload,
        isAuthenticated: !!action.payload,
        loading: false,
        error: null,
      };
    case AUTH_ACTIONS.SET_ERROR:
      return {
        ...state,
        error: action.payload,
        loading: false,
      };
    case AUTH_ACTIONS.CLEAR_ERROR:
      return {
        ...state,
        error: null,
      };
    case AUTH_ACTIONS.LOGOUT:
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        loading: false,
        error: null,
      };
    default:
      return state;
  }
};

// Create context
const AuthContext = createContext();

// Provider component
export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Initialize reCAPTCHA
  const initializeRecaptcha = () => {
    if (!window.recaptchaVerifier) {
      window.recaptchaVerifier = new RecaptchaVerifier(
        'recaptcha-container',
        {
          size: 'invisible',
          callback: (response) => {
            // reCAPTCHA solved, allow signInWithPhoneNumber
            console.log('reCAPTCHA solved');
          },
          'expired-callback': () => {
            // Reset reCAPTCHA
            console.log('reCAPTCHA expired');
          },
        },
        auth
      );
    }
  };

  // Phone number authentication
  const signInWithPhone = async (phoneNumber) => {
    try {
      dispatch({ type: AUTH_ACTIONS.SET_LOADING, payload: true });
      dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });

      initializeRecaptcha();

      const appVerifier = window.recaptchaVerifier;
      const confirmationResult = await signInWithPhoneNumber(
        auth,
        phoneNumber,
        appVerifier
      );

      // Store confirmation result for verification
      window.confirmationResult = confirmationResult;
      
      toast.success('OTP sent successfully!');
      return { success: true, confirmationResult };
    } catch (error) {
      console.error('Phone auth error:', error);
      dispatch({ 
        type: AUTH_ACTIONS.SET_ERROR, 
        payload: error.message || 'Failed to send OTP' 
      });
      toast.error(error.message || 'Failed to send OTP');
      return { success: false, error: error.message };
    } finally {
      dispatch({ type: AUTH_ACTIONS.SET_LOADING, payload: false });
    }
  };

  // Verify OTP
  const verifyOTP = async (otp) => {
    try {
      dispatch({ type: AUTH_ACTIONS.SET_LOADING, payload: true });
      dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });

      if (!window.confirmationResult) {
        throw new Error('No phone sign-in in progress');
      }

      const result = await window.confirmationResult.confirm(otp);
      const user = result.user;

      // Get user data from backend
      const userData = await fetchUserData(user.uid);
      
      dispatch({ 
        type: AUTH_ACTIONS.SET_USER, 
        payload: { ...user, ...userData } 
      });
      
      toast.success('Login successful!');
      return { success: true };
    } catch (error) {
      console.error('OTP verification error:', error);
      dispatch({ 
        type: AUTH_ACTIONS.SET_ERROR, 
        payload: error.message || 'Invalid OTP' 
      });
      toast.error(error.message || 'Invalid OTP');
      return { success: false, error: error.message };
    } finally {
      dispatch({ type: AUTH_ACTIONS.SET_LOADING, payload: false });
    }
  };

  // Fetch user data from backend
  const fetchUserData = async (uid) => {
    try {
      const response = await fetch(`/api/asha-worker/${uid}`);
      if (response.ok) {
        const userData = await response.json();
        return userData;
      }
      return {};
    } catch (error) {
      console.error('Error fetching user data:', error);
      return {};
    }
  };

  // Logout
  const logout = async () => {
    try {
      await signOut(auth);
      dispatch({ type: AUTH_ACTIONS.LOGOUT });
      toast.success('Logged out successfully');
    } catch (error) {
      console.error('Logout error:', error);
      toast.error('Failed to logout');
    }
  };

  // Clear error
  const clearError = () => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
  };

  // Listen for auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userData = await fetchUserData(user.uid);
          dispatch({ 
            type: AUTH_ACTIONS.SET_USER, 
            payload: { ...user, ...userData } 
          });
        } catch (error) {
          console.error('Error fetching user data:', error);
          dispatch({ type: AUTH_ACTIONS.SET_USER, payload: user });
        }
      } else {
        dispatch({ type: AUTH_ACTIONS.LOGOUT });
      }
    });

    return unsubscribe;
  }, []);

  const value = {
    ...state,
    signInWithPhone,
    verifyOTP,
    logout,
    clearError,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
