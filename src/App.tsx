import { Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AiStatusProvider } from './lib/aiStatus';
import { Layout } from './components/Layout';
import Landing from './pages/Landing';
import Studio from './pages/Studio';
import Lab from './pages/Lab';
import Compare from './pages/Compare';
import Library from './pages/Library';
import MyExperiments from './pages/MyExperiments';
import Demo from './pages/Demo';
import About from './pages/About';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AiStatusProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Landing />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/library" element={<Library />} />
            <Route path="/lab/:simulationId" element={<Lab />} />
            <Route path="/compare/:simulationId" element={<Compare />} />
            <Route path="/experiments" element={<MyExperiments />} />
            <Route path="/demo" element={<Demo />} />
            <Route path="/about" element={<About />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AiStatusProvider>
    </MotionConfig>
  );
}
