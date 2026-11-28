import { useProject } from './store/projectStore';
import { useUI } from './store/uiStore';
import ProjectsScreen from './components/ProjectsScreen';
import Editor from './components/Editor';
import UpdateBanner from './components/UpdateBanner';

export default function App() {
  const project = useProject((s) => s.project);
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="h-full w-full flex flex-col">
      {project ? <Editor /> : <ProjectsScreen />}
      <UpdateBanner />
      <div className="fixed left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 items-center pointer-events-none" style={{ top: "calc(env(safe-area-inset-top) + 56px)" }}>
        {toasts.map((t) => (
          <div key={t.id} className={`px-4 py-2 rounded-xl shadow-xl text-sm font-medium ${t.kind === 'error' ? 'bg-hot text-white' : t.kind === 'ok' ? 'bg-emerald-500 text-ink-950' : 'bg-ink-600 text-white'}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
