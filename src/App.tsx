import { useEditorStore } from './store/editorStore';
import { MediaUploader } from './components/media/MediaUploader';
import { BatchClipperStudio } from './components/clipper/BatchClipperStudio';

export function App() {
  const video = useEditorStore(s => s.video);
  return video ? <BatchClipperStudio key={video.url} video={video} /> : <MediaUploader />;
}

export default App;
