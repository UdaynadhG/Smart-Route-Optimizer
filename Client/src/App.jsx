import Home from './components/public/Home';
import AuthPage from './components/public/AuthPage';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import RootLayout from './components/RootLayout.jsx';
import RouteBuilder from './components/private/RouteBuilder.jsx';
import RouteResults from './components/private/RouteResults.jsx';
import Dashboard from './components/private/Dashboard.jsx';

function App() {
    let browObj = createBrowserRouter([
        {
            path: '',
            element: <RootLayout />,
            children: [
                { index: true, element: <Home /> },
                { path: 'auth', element: <AuthPage /> },
                { path: 'dashboard', element: <Dashboard /> },
                { path: 'route-builder', element: <RouteBuilder /> },
                { path: 'route-results/:id', element: <RouteResults /> }
            ]
        }
    ]);

    return <RouterProvider router={browObj} />;
}

export default App;
