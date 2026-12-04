import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';

class Boundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() { return this.state.error ? <div className="m-8 rounded-xl bg-red-50 p-6 text-red-800"><h1 className="font-bold">Something went wrong on this page.</h1><p className="text-sm">{String(this.state.error.message)}</p><button className="btn btn-primary mt-3" onClick={() => window.location.assign('/')}>Back to dashboard</button></div> : this.props.children; }
}
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><Boundary><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></Boundary></React.StrictMode>);
