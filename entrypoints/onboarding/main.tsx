import { render } from 'preact';
import '@/assets/ui.css';
import { OnboardingApp } from './OnboardingApp';

render(<OnboardingApp />, document.getElementById('app')!);
