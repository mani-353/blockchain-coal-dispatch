
import React from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton, WalletDisconnectButton } from '@solana/wallet-adapter-react-ui';
import { motion } from 'framer-motion';
import { Wallet } from 'lucide-react';

const WalletConnect: React.FC = () => {
  const { connected, publicKey } = useWallet();

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-4"
    >
      {!connected ? (
        <div className="relative">
          <WalletMultiButton className="!bg-gradient-to-r !from-solana-purple !to-web3-violet !border-0 !rounded-lg !px-6 !py-3 !text-white !font-medium hover:!scale-105 !transition-transform !duration-200" />
          <div className="absolute inset-0 bg-gradient-to-r from-solana-purple to-web3-violet opacity-50 blur-lg -z-10"></div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="glass-card px-4 py-2 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-solana-green" />
            <span className="text-sm text-gray-300">
              {publicKey?.toString().slice(0, 4)}...{publicKey?.toString().slice(-4)}
            </span>
          </div>
          <WalletDisconnectButton className="!bg-red-600/20 !border !border-red-500/30 !rounded-lg !px-4 !py-2 !text-red-400 hover:!bg-red-600/30 !transition-colors" />
        </div>
      )}
    </motion.div>
  );
};

export default WalletConnect;
