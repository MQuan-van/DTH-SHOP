import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import { CINEMATIC_CONFIG } from '../../experience/motion/motion.config.mjs';
import { usePublishedExperience } from '../../experience/home/usePublishedExperience';
import { useStore } from '../useStore.jsx';
import { useOutletContext, useLocation } from 'react-router-dom';
import { HOME_CONFIG, enabledSections } from './home.config.mjs';
import { useReducedMotion } from './hooks/useStudioMotion.js';
import HeroSection from './sections/Hero/HeroSection.jsx';
import WorkflowSection from './sections/Workflow/WorkflowSection.jsx';
import CategoriesSection from './sections/Categories/CategoriesSection.jsx';
import FeaturedSection from './sections/Featured/FeaturedSection.jsx';
import FitmentSection from './sections/Fitment/FitmentSection.jsx';
import './home.tokens.css';
const CinematicHome = lazy(() => import('../../experience/home/CinematicHome'));
// DTH Studio Atelier 22H.1
const StudioAtelier22H = lazy(() => import('../../experience/commerce23/Studio23.jsx'));
const StudioGallery24 = lazy(() => import('../../experience/gallery24/StudioGallery24.jsx'));
const StudioSpatial25 = lazy(() => import('../../experience/spatial25/StudioSpatial25.jsx'));
const SECTION_COMPONENTS = { hero: HeroSection, workflow: WorkflowSection, categories: CategoriesSection, featured: FeaturedSection, fitment: FitmentSection };
function LegacyHomePage() {
  const { data } = useStore();
  const { chooseVehicle } = useOutletContext();
  const reduced = useReducedMotion();
  const [motionRequested, setMotionRequested] = useState(HOME_CONFIG.motion.enabled);
  const motionEnabled = motionRequested && !reduced;
  useLayoutEffect(() => {
    document.documentElement.dataset.dthHome = 'true';
    return () => { delete document.documentElement.dataset.dthHome; };
  }, []);
  if (!data.products.length) return <div className="dth-empty">The catalog is empty. Run the catalog seed command.</div>;
  return <div className="home-studio" data-motion={motionEnabled ? 'on' : 'off'}>
    {enabledSections().map(id => {
      const Section = SECTION_COMPONENTS[id];
      return Section ? <Section key={id} config={HOME_CONFIG[id]} motion={HOME_CONFIG.motion}
        motionEnabled={motionEnabled} reduced={reduced} chooseVehicle={chooseVehicle}
        onToggleMotion={() => setMotionRequested(value => !value)} /> : null;
    })}
  </div>;
}
export default function HomePage() {
  const location22H = useLocation();
  const studioMode = new URLSearchParams(location22H.search).get('studio');
  const StudioView22H = studioMode === 'classic' ? CinematicHome : studioMode === 'precision' ? StudioAtelier22H : studioMode === 'gallery24' ? StudioGallery24 : StudioSpatial25;
  const experience=usePublishedExperience();
  // The default statement is DOM-only and must not wait for published GLB metadata.
  if (StudioView22H === StudioSpatial25) return <Suspense fallback={<div className="dth-empty" style={{ background: '#000', minHeight: '100svh' }} aria-label="Opening Studio"/>}><StudioSpatial25 config={experience.config} version={experience.version} binding={experience.binding}/></Suspense>;
  if(experience.loading)return <div className="dth-empty" role="status">Opening the product studio…</div>;
  return CINEMATIC_CONFIG.enabled && experience.config.enabled ? <Suspense fallback={<div className="dth-empty" role="status">Opening the product studio…</div>}><StudioView22H config={experience.config} version={experience.version} binding={experience.binding} /></Suspense> : <LegacyHomePage />;
}
