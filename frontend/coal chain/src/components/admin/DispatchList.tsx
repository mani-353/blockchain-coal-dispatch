//src/components/admin/DispatchList.tsx
import React from 'react';
import { motion } from 'framer-motion';
import { Dispatch } from '../../types/dispatch';
import DispatchCard from '../DispatchCard';
import { Button } from '../ui/button';

interface DispatchListProps {
  dispatches: Dispatch[];
  onSelectDispatch: (dispatch: Dispatch) => void;
  onLockPayment: (dispatchId: string) => void;
  onConfirmDelivery: (dispatchId: string) => void;
  onRevertDispatch: (dispatchId: string) => void;
  actionLoading: { [key: string]: boolean };
  currentUserPublicKey?: string; // Add this
}
const DispatchList: React.FC<DispatchListProps> = ({
  dispatches,
  onSelectDispatch,
  onLockPayment,
  onConfirmDelivery,
  onRevertDispatch,
  actionLoading,
  currentUserPublicKey // Add this
}) => {

  return (
    <div className="lg:col-span-2 space-y-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <h2 className="text-xl font-semibold text-white mb-4">All Dispatches</h2>
        <div className="space-y-4">
          {dispatches.length === 0 ? (
            <div className="text-center text-gray-400 py-8">
              No dispatches found
            </div>
          ) : (
            dispatches.map((dispatch) => (
              <DispatchCard
                key={dispatch.id}
                dispatch={dispatch}
                onClick={() => onSelectDispatch(dispatch)}
                onLockPayment={onLockPayment}
                onConfirmDelivery={onConfirmDelivery}
                onRevertDispatch={onRevertDispatch}
                actionLoading={actionLoading}
                currentUserPublicKey={currentUserPublicKey} // Add this
              />
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default DispatchList;
