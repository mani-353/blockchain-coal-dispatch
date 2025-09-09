//src/pages/Index.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, User, Truck, Eye, BarChart3 } from 'lucide-react';
import WalletConnect from '../components/WalletConnect';
import UserDashboard from './UserDashboard';
import AdminDashboard from './AdminDashboard';
import AdminAuth from '../components/AdminAuth';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';

type UserRole = 'admin' | 'user' | null;

const Index = () => {
  const { connected } = useWallet();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [userRole, setUserRole] = useState<UserRole>(null);

  const features = [
    {
      icon: Truck,
      title: 'Real-time Tracking',
      description: 'Monitor coal dispatches with live GPS and sensor data on interactive maps'
    },
    {
      icon: Shield,
      title: 'Blockchain Security',
      description: 'Immutable records on Solana ensure complete transparency and tamper-proof data'
    },
    {
      icon: Eye,
      title: 'Supply Chain Visibility',
      description: 'Full transparency from mine to destination with automated verification'
    },
    {
      icon: BarChart3,
      title: 'Advanced Analytics',
      description: 'Comprehensive dashboards with data visualization and reporting tools'
    }
  ];

  // // Show admin authentication if admin role is selected but not authenticated
  // if (userRole === 'admin' && !isAuthenticated) {
  //   return <AdminAuth />;
  // }

  // Show dashboards if authenticated and role is selected
  // if (connected && userRole && (userRole === 'user' || (userRole === 'admin' && isAuthenticated))) {
  //   return (
  //     <AnimatePresence mode="wait">
  //       {userRole === 'admin' ? (
  //         <motion.div
  //           key="admin"
  //           initial={{ opacity: 0, x: 100 }}
  //           animate={{ opacity: 1, x: 0 }}
  //           exit={{ opacity: 0, x: -100 }}
  //           transition={{ duration: 0.3 }}
  //         >
  //           <AdminDashboard />
  //         </motion.div>
  //       ) : (
  //         <motion.div
  //           key="user"
  //           initial={{ opacity: 0, x: 100 }}
  //           animate={{ opacity: 1, x: 0 }}
  //           exit={{ opacity: 0, x: -100 }}
  //           transition={{ duration: 0.3 }}
  //         >
  //           <UserDashboard />
  //         </motion.div>
  //       )}
  //     </AnimatePresence>
  //   );
  // }

  return (
    <div className="min-h-screen bg-dark-gradient">
      {/* Header */}
      <header className="relative z-10 p-6">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3"
          >
            <div className="w-10 h-10 bg-web3-gradient rounded-lg flex items-center justify-center">
              <Truck className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">CoalChain</h1>
              <p className="text-xs text-gray-400">Blockchain Transparency</p>
            </div>
          </motion.div>

          <WalletConnect />
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="text-center mb-16"
          >
            <h1 className="text-5xl md:text-7xl font-bold text-white mb-6">
              Blockchain for{' '}
              <span className="bg-gradient-to-r from-solana-purple to-solana-green bg-clip-text text-transparent">
                Coal Dispatch
              </span>
              <br />
              Transparency
            </h1>
            <p className="text-xl text-gray-300 max-w-3xl mx-auto mb-8">
              Revolutionary supply chain integrity powered by Solana blockchain.
              Track coal dispatches from mine to destination with real-time sensor data and immutable records.
            </p>

            {connected ? (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex justify-center gap-4"
              >
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-solana-purple to-web3-violet text-white px-8 py-4 text-lg font-medium hover:scale-105 transition-transform"
                  onClick={() => navigate('/user/dashboard')}
                >
                  <User className="w-5 h-5 mr-2" />
                  Enter as User
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-solana-purple/50 text-solana-purple px-8 py-4 text-lg font-medium hover:bg-solana-purple/10 hover:scale-105 transition-all"
                  onClick={() => navigate('/admin/auth')}
                >
                  <Shield className="w-5 h-5 mr-2" />
                  Enter as Admin
                </Button>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex justify-center"
              >
                <div className="glass-card p-6 rounded-lg">
                  <p className="text-gray-300 mb-4">Connect your Solana wallet to get started</p>
                  <WalletConnect />
                </div>
              </motion.div>
            )}
          </motion.div>

          {/* Features Grid */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.8 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-16"
          >
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + index * 0.1 }}
                whileHover={{ scale: 1.05 }}
                className="group"
              >
                <Card className="glass-card border-white/10 h-full group-hover:border-solana-purple/30 transition-all duration-300">
                  <CardContent className="p-6 text-center">
                    <div className="w-12 h-12 bg-gradient-to-r from-solana-purple to-web3-violet rounded-lg flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                      <feature.icon className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-lg font-semibold text-white mb-3">{feature.title}</h3>
                    <p className="text-gray-400 text-sm leading-relaxed">{feature.description}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>

          {/* Background Elements */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-solana-purple/10 rounded-full blur-3xl animate-pulse"></div>
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-solana-green/10 rounded-full blur-3xl animate-pulse delay-1000"></div>
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-128 h-128 bg-web3-blue/5 rounded-full blur-3xl animate-pulse delay-2000"></div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-black/20 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="text-center text-gray-400">
            <p>&copy; 2024 CoalChain. Powered by Solana blockchain technology.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
