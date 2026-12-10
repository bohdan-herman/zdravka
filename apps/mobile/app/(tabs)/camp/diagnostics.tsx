import { WithCamp } from '../../../src/features/camp/WithCamp';
import { DiagnosticsScreen } from '../../../src/features/diagnostics/DiagnosticsScreen';
import { SyncDiagnosticsRows } from '../../../src/features/sync/SyncDiagnosticsRows';

export default function DiagnosticsRoute() {
  return (
    <DiagnosticsScreen>
      <WithCamp render={(camp) => <SyncDiagnosticsRows camp={camp} />} />
    </DiagnosticsScreen>
  );
}
