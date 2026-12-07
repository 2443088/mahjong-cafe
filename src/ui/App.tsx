import { useGame } from '../store/gameStore';
import { Lobby } from './screens/Lobby';
import { Paham } from './screens/Paham';
import { Table } from './screens/Table';
import { WaitingRoom } from './screens/WaitingRoom';
import { useView } from './useT';

export default function App() {
  const role = useGame((s) => s.role);
  const started = useGame((s) => s.started);
  const toast = useGame((s) => s.toast);
  const v = useView();
  let screen;
  if (!role) screen = <Lobby />;
  else if (!started) screen = <WaitingRoom />;
  else if (v?.phase === 'TUTORIAL') screen = <Paham />;
  else screen = <Table />;
  return (
    <>
      {screen}
      {toast && <div key={toast.id} className={`toast ${toast.kind}`} role="alert">{toast.msg}</div>}
    </>
  );
}
