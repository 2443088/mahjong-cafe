import { useGame } from './store/gameStore';
import { Lobby } from './ui/screens/Lobby';
import { Paham } from './ui/screens/Paham';
import { Table } from './ui/screens/Table';

export default function App() {
  const phase = useGame((s) => s.game?.phase);
  const toast = useGame((s) => s.toast);
  return (
    <>
      {!phase ? <Lobby /> : phase === 'TUTORIAL' ? <Paham /> : <Table />}
      {toast && <div key={toast.id} className={`toast ${toast.kind}`} role="alert">{toast.msg}</div>}
    </>
  );
}
