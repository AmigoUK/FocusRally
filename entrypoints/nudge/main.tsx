import { render } from 'preact';
import '@/assets/ui.css';
import { NudgeApp } from './NudgeApp';

render(<NudgeApp />, document.getElementById('app')!);
