import axios from 'axios';
import { watchLogin } from './sessionExpiry';

const axiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// An expired login signs the seller out (both this instance and plain axios calls).
watchLogin(axiosInstance);
watchLogin(axios);

export const setAuthToken = (token) => {
  if (token) {
    axiosInstance.defaults.headers.common['Authorization'] =`Bearer ${token}`;
  } else {
    delete axiosInstance.defaults.headers.common['Authorization'];
  }
};

export default axiosInstance;
