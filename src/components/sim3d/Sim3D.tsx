import React, { Suspense } from 'react';
import { Question } from '../../types';

// Loaded only when a 3D simulation opens: the 3D library is large, and nothing else on the site uses it
const FuseBoardSim = React.lazy(() => import('./FuseBoardSim'));

export const Sim3D: React.FC<{ scene: NonNullable<Question['scene3d']>; value: string; onChange: (json: string) => void }> = ({ value, onChange }) => (
  <Suspense
    fallback={
      <div className="h-full grid place-items-center text-sm text-slate-500" role="status">
        Setting up the job…
      </div>
    }
  >
    <FuseBoardSim value={value} onChange={onChange} />
  </Suspense>
);
