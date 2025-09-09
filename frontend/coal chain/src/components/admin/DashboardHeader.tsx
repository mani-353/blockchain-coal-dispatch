//src/components/admin/DashboardHeader.tsx
import React from 'react';
import { motion } from 'framer-motion';
import { Shield } from 'lucide-react';
import { Badge } from '../ui/badge';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import NotificationBell from '../NotificationBell';
interface DashboardHeaderProps {
  walletConnected: boolean;
}
const DashboardHeader: React.FC<DashboardHeaderProps> = ({ walletConnected }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-between items-center"
    >
      <div>
        <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
          <Shield className="w-8 h-8 text-solana-purple" />
          Admin Dashboard
        </h1>
        <p className="text-gray-400">Monitor all dispatches and system operations</p>
      </div>
      <div className="flex items-center gap-4">
        <Badge className="bg-solana-purple/20 text-solana-purple border-solana-purple/30 px-4 py-2">
          ADMIN ACCESS
        </Badge>
        <WalletMultiButton />
        <NotificationBell />
      </div>
    </motion.div>
  );
};

export default DashboardHeader;
