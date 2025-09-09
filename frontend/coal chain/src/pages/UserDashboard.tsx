//src/pages/UserDashboard.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, PublicKey } from '@solana/web3.js';
import * as anchor from '@project-serum/anchor';
import { Truck, Package, Clock, DollarSign, Search, Eye, LogOut, User } from 'lucide-react';
import { Dispatch } from '../types/dispatch';
import DispatchCard from '../components/DispatchCard';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, Transition } from '@headlessui/react';
import idl from '../idl.json';
import { toast } from 'react-hot-toast';

const programId = new PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX');
const network = anchor.web3.clusterApiUrl('devnet');
const opts: anchor.web3.ConfirmOptions = {
  preflightCommitment: 'processed',
};

// Define authorized users
const AUTHORIZED_USERS = [
  { username: 'ministry_coal', password: 'coal_ministry_2024', name: 'Ministry of Coal' },
  { username: 'mcl_company', password: 'mcl_secure_2024', name: 'MCL Company' },
  { username: 'dgms_user', password: 'dgms_access_2024', name: 'DGMS' }
];

interface SensorEntry {
  timestamp: number;
  weight: number;
  latitude: number;
  longitude: number;
}

interface LoginFormData {
  username: string;
  password: string;
}

interface AuthenticatedUser {
  username: string;
  name: string;
}

const UserDashboard: React.FC = () => {
  const { publicKey, connected, signTransaction } = useWallet();
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [filteredDispatches, setFilteredDispatches] = useState<Dispatch[]>([]);
  const [selectedDispatch, setSelectedDispatch] = useState<Dispatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState<anchor.Program | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Authentication states
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showLogin, setShowLogin] = useState(true);
  const [loginData, setLoginData] = useState<LoginFormData>({ username: '', password: '' });
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [loginError, setLoginError] = useState('');

  // Initialize program
  useEffect(() => {
    if (connected && publicKey) {
      try {
        const connection = new Connection(network, opts.preflightCommitment);
        const provider = new anchor.AnchorProvider(
          connection,
          { publicKey, signTransaction } as any,
          opts
        );
        const programInstance = new anchor.Program(idl as anchor.Idl, programId, provider);
        setProgram(programInstance);
      } catch (err) {
        console.error('Failed to initialize program:', err);
        setError('Failed to initialize blockchain connection');
      }
    }
  }, [connected, publicKey, signTransaction]);

  const fetchSensorData = useCallback(
    async (dispatchId: number): Promise<SensorEntry[]> => {
      if (!program) return [];

      try {
        const idBuffer = Buffer.alloc(8);
        idBuffer.writeBigUInt64LE(BigInt(dispatchId));

        const [ledgerPDA] = await PublicKey.findProgramAddress(
          [Buffer.from("ledger"), idBuffer],
          program.programId
        );

        const ledgerAccount = await program.account.dispatchLedger.fetch(ledgerPDA);

        return ledgerAccount.entries.map((entry: any) => ({
          timestamp: parseInt(entry.timestamp.toString()) * 1000,
          weight: entry.weight,
          latitude: entry.latitude,
          longitude: entry.longitude,
        }));
      } catch (error) {
        console.error(`Failed to fetch sensor data for dispatch ${dispatchId}:`, error);
        return [];
      }
    },
    [program]
  );

  const fetchDispatches = useCallback(async () => {
    if (!connected || !publicKey || !program) return;
    setLoading(true);
    setError(null);

    try {
      // Fetch all dispatch accounts (read-only access for users)
      const allDispatchAccounts = await program.account.dispatch.all();

      const mappedDispatches = await Promise.all(
        allDispatchAccounts.map(async (d) => {
          const account = d.account;
          const sensorData = await fetchSensorData(account.id.toNumber());

          const latestSensor = sensorData.length > 0 ? sensorData[sensorData.length - 1] : null;
          const status = Object.keys(account.status)[0].toLowerCase();

          return {
            id: `DISP${account.id.toString().padStart(3, '0')}`,
            sender: account.sender,
            publicKey: account.sender.toBase58(),
            receiverKey: account.receiver.toBase58(),
            origin: {
              lat: latestSensor?.latitude || 0,
              lng: latestSensor?.longitude || 0,
              address: 'Origin Location'
            },
            destination: {
              lat: account.destinationLat,
              lng: account.destinationLng,
              address: `Destination (${account.destinationLat.toFixed(4)}, ${account.destinationLng.toFixed(4)})`
            },
            coalType: account.material,
            quantity: account.totalLoadTons,
            status: status,
            driver: account.driverName,
            vehicleId: account.vehicleNumber,
            createdAt: account.createdAt.toNumber() * 1000,
            estimatedDelivery: (account.createdAt.toNumber() + 3 * 24 * 60 * 60) * 1000,
            currentLocation: latestSensor ? {
              lat: latestSensor.latitude,
              lng: latestSensor.longitude,
              address: `Current: (${latestSensor.latitude.toFixed(4)}, ${latestSensor.longitude.toFixed(4)})`
            } : { lat: 0, lng: 0, address: 'Location not available' },
            sensorData: sensorData,
            price: account.totalCost.toNumber() / anchor.web3.LAMPORTS_PER_SOL,
            customer: account.receiver.toBase58().slice(0, 8) + '...',
            gpsConfirmed: account.gpsConfirmed,
            loadValidated: account.loadValidated,
            isPaymentReleased: account.isPaymentReleased,
          } as unknown as Dispatch;
        })
      );

      setDispatches(mappedDispatches);
      setFilteredDispatches(mappedDispatches);
    } catch (error) {
      console.error('Error fetching dispatches:', error);
      setError('Failed to fetch dispatch data from blockchain');
    }

    setLoading(false);
  }, [connected, publicKey, program, fetchSensorData]);

  useEffect(() => {
    if (connected && program && isAuthenticated) {
      fetchDispatches();
    } else {
      setDispatches([]);
      setFilteredDispatches([]);
    }
  }, [connected, program, isAuthenticated, fetchDispatches]);

  // Handle search functionality
  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredDispatches(dispatches);
    } else {
      const filtered = dispatches.filter(dispatch =>
        dispatch.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dispatch.driver.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dispatch.vehicleId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dispatch.coalType.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredDispatches(filtered);
    }
  }, [searchTerm, dispatches]);

  const handleLogin = () => {
    const user = AUTHORIZED_USERS.find(
      u => u.username === loginData.username && u.password === loginData.password
    );

    if (user) {
      setCurrentUser({ username: user.username, name: user.name });
      setIsAuthenticated(true);
      setShowLogin(false);
      setLoginError('');
      toast.success(`Welcome, ${user.name}!`);
    } else {
      setLoginError('Invalid username or password');
      toast.error('Invalid credentials');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setShowLogin(true);
    setLoginData({ username: '', password: '' });
    setDispatches([]);
    setFilteredDispatches([]);
    setSelectedDispatch(null);
    toast.success('Logged out successfully');
  };

  const stats = {
    total: filteredDispatches.length,
    pending: filteredDispatches.filter(d => d.status === 'pending').length,
    inTransit: filteredDispatches.filter(d => d.status === 'intransit').length,
    delivered: filteredDispatches.filter(d => d.status === 'delivered').length,
    totalValue: filteredDispatches.reduce((sum, d) => sum + d.price, 0),
    avgWeight: filteredDispatches.reduce((sum, d) => sum + d.quantity, 0) / (filteredDispatches.length || 1),
  };

  // Login Dialog
  if (showLogin || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-dark-gradient flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card p-8 max-w-md w-full"
        >
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-solana-purple/20 rounded-full mx-auto mb-4 flex items-center justify-center">
              <User className="w-8 h-8 text-solana-purple" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">Coal Dispatch Portal</h2>
            <p className="text-gray-400">Authorized Personnel Only</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Username</label>
              <input
                type="text"
                value={loginData.username}
                onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
                className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-solana-purple"
                placeholder="Enter your username"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Password</label>
              <input
                type="password"
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-solana-purple"
                placeholder="Enter your password"
                onKeyPress={(e) => e.key === 'Enter' && handleLogin()}
              />
            </div>
          </div>

          {loginError && (
            <div className="mt-4 p-3 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {loginError}
            </div>
          )}

          <button
            onClick={handleLogin}
            className="w-full mt-6 bg-solana-purple hover:bg-solana-purple/80 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Login
          </button>

          <div className="mt-6 text-xs text-gray-500 text-center">
            <p>Authorized Users:</p>
            <p>• Ministry of Coal • MCL Company • DGMS</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-gradient p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex justify-between items-center"
        >
          <div>
            <h1 className="text-3xl font-bold text-white mb-2">Coal Dispatch Monitor</h1>
            <p className="text-gray-400">
              Welcome, <span className="text-solana-purple font-medium">{currentUser?.name}</span> - Read-only access
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center space-x-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 px-4 py-2 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </motion.div>

        {error && (
          <div className="bg-red-500/20 border border-red-500/30 rounded-lg p-4 text-red-400">
            {error}
            <button
              onClick={() => setError(null)}
              className="ml-4 text-sm underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="relative"
        >
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search by Dispatch ID, Driver, Vehicle, or Coal Type..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-solana-purple"
            />
          </div>
        </motion.div>

        {connected ? (
          <>
            {/* Stats Cards */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="grid grid-cols-1 md:grid-cols-5 gap-6"
            >
              <Card className="glass-card border-white/10">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-400">Total Dispatches</CardTitle>
                  <Package className="w-4 h-4 text-solana-purple" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.total}</div>
                </CardContent>
              </Card>

              <Card className="glass-card border-white/10">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-400">Pending</CardTitle>
                  <Clock className="w-4 h-4 text-yellow-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.pending}</div>
                </CardContent>
              </Card>

              <Card className="glass-card border-white/10">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-400">In Transit</CardTitle>
                  <Truck className="w-4 h-4 text-web3-blue" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.inTransit}</div>
                </CardContent>
              </Card>

              <Card className="glass-card border-white/10">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-400">Delivered</CardTitle>
                  <Package className="w-4 h-4 text-solana-green" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.delivered}</div>
                </CardContent>
              </Card>

              <Card className="glass-card border-white/10">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-400">Total Value</CardTitle>
                  <DollarSign className="w-4 h-4 text-solana-green" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">
                    ${stats.totalValue.toLocaleString()}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {loading && (
              <div className="text-center text-white">
                <div className="inline-flex items-center">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Loading blockchain data...
                </div>
              </div>
            )}

            {/* Dispatches Grid */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {filteredDispatches.map((dispatch, index) => (
                <motion.div
                  key={dispatch.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 + index * 0.1 }}
                >
                  <div className="glass-card p-6 hover:border-solana-purple/50 transition-colors cursor-pointer"
                    onClick={() => setSelectedDispatch(dispatch)}>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white">{dispatch.id}</h3>
                        <p className="text-sm text-gray-400">{dispatch.coalType}</p>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${dispatch.status === 'delivered' ? 'bg-green-500/20 text-green-400' :
                        dispatch.status === 'intransit' ? 'bg-blue-500/20 text-blue-400' :
                          'bg-yellow-500/20 text-yellow-400'
                        }`}>
                        {dispatch.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-400">Driver:</span>
                        <span className="text-white">{dispatch.driver}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Vehicle:</span>
                        <span className="text-white">{dispatch.vehicleId}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Quantity:</span>
                        <span className="text-white">{dispatch.quantity} tons</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">Value:</span>
                        <span className="text-white">${dispatch.price.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center text-solana-purple text-sm">
                      <Eye className="w-4 h-4 mr-1" />
                      View Details
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>

            {filteredDispatches.length === 0 && !loading && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-16"
              >
                <Package className="w-16 h-16 mx-auto text-gray-500 mb-4" />
                <h3 className="text-xl font-semibold text-gray-300 mb-2">
                  {searchTerm ? 'No matching dispatches found' : 'No dispatches found'}
                </h3>
                <p className="text-gray-500">
                  {searchTerm ? 'Try adjusting your search criteria' : 'Dispatch data will appear here once available'}
                </p>
              </motion.div>
            )}
          </>
        ) : (
          <div className="text-center text-white mt-20">
            <div className="glass-card p-8 max-w-md mx-auto">
              <h2 className="text-2xl font-bold mb-4">Connect Wallet</h2>
              <p className="text-gray-300 mb-6">
                Connect your Solana wallet to access blockchain dispatch data.
              </p>
              <div className="w-8 h-8 bg-solana-purple/20 rounded-full mx-auto mb-4 flex items-center justify-center">
                <svg className="w-4 h-4 text-solana-purple" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dispatch Details Modal */}
      <Dialog open={!!selectedDispatch} onClose={() => setSelectedDispatch(null)} className="relative z-50">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="relative w-full max-w-2xl rounded-2xl glass-card p-6">
            <button
              onClick={() => setSelectedDispatch(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white text-xl"
            >
              &times;
            </button>

            {selectedDispatch && (
              <div>
                <Dialog.Title className="text-2xl font-bold text-white mb-6">
                  Dispatch Details - {selectedDispatch.id}
                </Dialog.Title>

                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-lg font-semibold text-white mb-2">Basic Information</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-400">Status:</span>
                          <span className={`font-medium ${selectedDispatch.status === 'delivered' ? 'text-green-400' :
                            selectedDispatch.status === 'intransit' ? 'text-blue-400' :
                              'text-yellow-400'
                            }`}>
                            {selectedDispatch.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">Coal Type:</span>
                          <span className="text-white">{selectedDispatch.coalType}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">Quantity:</span>
                          <span className="text-white">{selectedDispatch.quantity} tons</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">Value:</span>
                          <span className="text-white">${selectedDispatch.price.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-lg font-semibold text-white mb-2">Transport Details</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-400">Driver:</span>
                          <span className="text-white">{selectedDispatch.driver}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">Vehicle:</span>
                          <span className="text-white">{selectedDispatch.vehicleId}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">Created:</span>
                          <span className="text-white">
                            {new Date(selectedDispatch.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <h4 className="text-lg font-semibold text-white mb-2">Locations</h4>
                      <div className="space-y-2 text-sm">
                        <div>
                          <span className="text-gray-400">Origin:</span>
                          <p className="text-white text-xs">{selectedDispatch.origin.address}</p>
                        </div>
                        <div>
                          <span className="text-gray-400">Destination:</span>
                          <p className="text-white text-xs">{selectedDispatch.destination.address}</p>
                        </div>
                        <div>
                          <span className="text-gray-400">Current:</span>
                          <p className="text-white text-xs">{selectedDispatch.currentLocation.address}</p>
                        </div>
                      </div>
                    </div>

                    {selectedDispatch.sensorData && selectedDispatch.sensorData.length > 0 && (
                      <div>
                        <h4 className="text-lg font-semibold text-white mb-2">
                          Sensor Data ({selectedDispatch.sensorData.length} entries)
                        </h4>
                        <div className="max-h-32 overflow-y-auto space-y-1 text-xs">
                          {selectedDispatch.sensorData.slice(-5).map((sensor, idx) => (
                            <div key={idx} className="bg-white/5 p-2 rounded">
                              <div className="flex justify-between">
                                <span className="text-gray-400">Weight:</span>
                                <span className="text-white">{sensor.weight} tons</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-400">Location:</span>
                                <span className="text-white">
                                  {sensor.latitude.toFixed(4)}, {sensor.longitude.toFixed(4)}
                                </span>
                              </div>
                              <div className="text-gray-500 text-xs">
                                {new Date(sensor.timestamp).toLocaleString()}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Dialog.Panel>
        </div>
      </Dialog>
    </div>
  );
};

export default UserDashboard;