import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:5000/api';

const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

export default api;
