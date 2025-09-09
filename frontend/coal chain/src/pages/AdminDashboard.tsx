// src/components/AdminDashboard.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, PublicKey, SystemProgram } from '@solana/web3.js';
import * as anchor from '@project-serum/anchor';
import idl from '../idl.json';
import { Dispatch } from '../types/dispatch';
import DashboardHeader from '../components/admin/DashboardHeader';
import DashboardStats from '../components/admin/DashboardStats';
import DispatchList from '../components/admin/DispatchList';
import SensorDataPanel from '../components/admin/SensorDataPanel';
import { Dialog, Transition } from '@headlessui/react';
import { BN } from '@project-serum/anchor';
import { toast } from 'react-hot-toast';

const programId = new PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX');
const network = anchor.web3.clusterApiUrl('devnet');
const opts: anchor.web3.ConfirmOptions = {
  preflightCommitment: 'processed',
};

interface SensorEntry {
  timestamp: number;
  weight: number;
  latitude: number;
  longitude: number;
}

interface SensorDataPanelProps {
  selectedDispatch: Dispatch | null;
  onStoreSensorData?: (dispatchId: string, weight: number, lat: number, lng: number) => Promise<void>;
}

const AdminDashboard: React.FC = () => {
  const [showInitForm, setShowInitForm] = useState(false);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    receiver: '',
    destinationLat: '',
    destinationLng: '',
    sourceLat: '', // Add this
    sourceLng: '', // Add this
    material: '',
    totalLoadTons: '',
    costperton: '',
    driverName: '',
    vehicleNumber: '',
  });

  const { publicKey, connected, signTransaction } = useWallet();
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [selectedDispatch, setSelectedDispatch] = useState<Dispatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<{ [key: string]: boolean }>({});
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState<anchor.Program | null>(null);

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

  const getDispatchPDA = useCallback((sender: PublicKey, dispatchId: number) => {
    const [dispatchPDA] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('dispatch'),
        sender.toBuffer(),
        Buffer.from(dispatchId.toString().padStart(8, '0'))
      ],
      programId
    );
    return dispatchPDA;
  }, []);

  const getLedgerPDA = useCallback((dispatchId: number) => {
    const [ledgerPDA] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('ledger'),
        Buffer.from(dispatchId.toString().padStart(8, '0'))
      ],
      programId
    );
    return ledgerPDA;
  }, []);

  const getEscrowPDA = useCallback((dispatchId: number) => {
    const [escrowPDA] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('escrow'),
        Buffer.from(dispatchId.toString().padStart(8, '0'))
      ],
      programId
    );
    return escrowPDA;
  }, []);

  const getSenderProfilePDA = useCallback((sender: PublicKey) => {
    const [senderProfilePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('profile'), sender.toBuffer()],
      programId
    );
    return senderProfilePDA;
  }, []);

  const fetchSensorData = useCallback(
    async (dispatchId: number): Promise<SensorEntry[]> => {
      if (!program) return [];

      try {
        // Convert dispatchId to Little Endian Buffer
        const idBuffer = Buffer.alloc(8);
        idBuffer.writeBigUInt64LE(BigInt(dispatchId));

        // Get PDA for DispatchLedger using correct seeds
        const [ledgerPDA] = await PublicKey.findProgramAddress(
          [Buffer.from("ledger"), idBuffer.slice(0)], // Use the full buffer
          program.programId
        );


        // Fetch ledger account
        const ledgerAccount = await program.account.dispatchLedger.fetch(ledgerPDA);

        // Parse entries safely
        return ledgerAccount.entries.map((entry: any) => ({
          timestamp: parseInt(entry.timestamp.toString()) * 1000, // convert to ms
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
      // Fetch all dispatch accounts
      const allDispatchAccounts = await program.account.dispatch.all();
      const dispatchAccounts = allDispatchAccounts.filter((d) =>
        d.account.sender.equals(publicKey) || d.account.receiver.equals(publicKey)
      );


      const mappedDispatches = await Promise.all(
        dispatchAccounts.map(async (d) => {
          const account = d.account;
          const sensorData = await fetchSensorData(account.id.toNumber());

          // Get latest sensor data for current location
          const latestSensor = sensorData.length > 0 ? sensorData[sensorData.length - 1] : null;

          // Convert status enum
          const status = Object.keys(account.status)[0].toLowerCase();

          return {
            id: `DISP${account.id.toString().padStart(3, '0')}`,
            sender: account.sender, // ✅ Add this line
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
            isCurrentUserSender: account.sender.equals(publicKey),
            isCurrentUserReceiver: account.receiver.equals(publicKey),
          } as unknown as Dispatch;
        })
      );

      setDispatches(mappedDispatches);
    } catch (error) {
      console.error('Error fetching dispatches:', error);
      setError('Failed to fetch dispatch data from blockchain');
    }

    setLoading(false);
  }, [connected, publicKey, program, fetchSensorData]);

  useEffect(() => {
    if (connected && program) {
      fetchDispatches();
    } else {
      setDispatches([]);
    }
  }, [connected, program, fetchDispatches]);

  const stats = {
    total: dispatches.length,
    pending: dispatches.filter(d => d.status === 'pending').length,
    inTransit: dispatches.filter(d => d.status === 'intransit').length,
    delivered: dispatches.filter(d => d.status === 'delivered').length,
    totalRevenue: dispatches.reduce((sum, d) => sum + d.price, 0),
    avgWeight: dispatches.reduce((sum, d) => sum + d.quantity, 0) / (dispatches.length || 1),
  };

  const setDispatchLoading = (dispatchId: string, loading: boolean) => {
    setActionLoading(prev => ({ ...prev, [dispatchId]: loading }));
  };

  const handleLockPayment = async (dispatchId: string) => {
    if (!program || !publicKey) {
      toast.error('Wallet not connected or program not initialized');
      return;
    }

    const dispatch = dispatches.find(d => d.id === dispatchId);
    if (!dispatch) {
      toast.error('Dispatch not found');
      return;
    }

    if (!dispatch.isCurrentUserReceiver) {
      toast.error('Only the receiver can lock payment');
      return;
    }

    if (dispatch.status !== 'pending') {
      toast.error('Can only lock payment for pending dispatches');
      return;
    }

    try {
      setDispatchLoading(dispatchId, true);

      const numericId = parseInt(dispatchId.replace('DISP', ''));
      const senderPubkey = new PublicKey(dispatch.sender);

      const [dispatchPDA] = await PublicKey.findProgramAddress(
        [
          Buffer.from("dispatch"),
          senderPubkey.toBuffer(),
          new BN(numericId).toArrayLike(Buffer, "le", 8),
        ],
        program.programId
      );

      const [senderProfilePDA] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), senderPubkey.toBuffer()],
        program.programId
      );

      const [receiverProfilePDA] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), publicKey.toBuffer()],
        program.programId
      );

      const [escrowPDA] = await PublicKey.findProgramAddress(
        [Buffer.from("escrow"), new BN(numericId).toArrayLike(Buffer, "le", 8)],
        program.programId
      );

      await program.methods
        .lockPayment()
        .accounts({
          dispatch: dispatchPDA,
          senderProfile: senderProfilePDA,
          receiverProfile: receiverProfilePDA, // Add this line
          receiver: publicKey,
          escrow: escrowPDA,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();

      toast.success('Payment locked successfully');
      await fetchDispatches();
    } catch (error) {
      console.error('Error locking payment:', error);
      toast.error('Failed to lock payment');
    } finally {
      setDispatchLoading(dispatchId, false);
    }
  };





  const handleConfirmDelivery = async (dispatchId: string) => {
    if (!program || !publicKey) {
      toast.error('Wallet not connected or program not initialized');
      return;
    }

    const dispatch = dispatches.find(d => d.id === dispatchId);
    if (!dispatch) {
      toast.error('Dispatch not found');
      return;
    }

    // Check if current user is the sender
    // Check if current user is the receiver (based on smart contract)
    if (!dispatch.isCurrentUserReceiver) {
      toast.error('Only the receiver can confirm delivery');
      return;
    }

    if (dispatch.status !== 'intransit') {
      toast.error('Can only confirm delivery for intransit dispatches');
      return;
    }

    try {
      setDispatchLoading(dispatchId, true);
      const numericId = parseInt(dispatchId.replace('DISP', ''));
      const senderPubkey = new PublicKey(dispatch.publicKey);

      const [dispatchPDA] = await PublicKey.findProgramAddress(
        [
          Buffer.from("dispatch"),
          senderPubkey.toBuffer(),
          new BN(numericId).toArrayLike(Buffer, "le", 8),
        ],
        program.programId
      );

      const [senderProfilePDA] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), senderPubkey.toBuffer()],
        program.programId
      );

      const [escrowPDA] = await PublicKey.findProgramAddress(
        [Buffer.from("escrow"), new BN(numericId).toArrayLike(Buffer, "le", 8)],
        program.programId
      );

      const [ledgerPDA] = await PublicKey.findProgramAddress(
        [Buffer.from("ledger"), new BN(numericId).toArrayLike(Buffer, "le", 8)],
        program.programId
      );

      await program.methods
        .confirmDelivery(dispatch.destination.lat, dispatch.destination.lng)
        .accounts({
          dispatch: dispatchPDA,
          senderProfile: senderProfilePDA,
          escrow: escrowPDA,
          ledger: ledgerPDA, // Add this line
          sender: senderPubkey,
          receiver: publicKey, // Add this line
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      toast.success('Delivery confirmed successfully');
      await fetchDispatches();
    } catch (error) {
      console.error('Error confirming delivery:', error);
      toast.error('Failed to confirm delivery');
    } finally {
      setDispatchLoading(dispatchId, false);
    }
  };

  const handleRevertDispatch = async (dispatchId: string) => {
    if (!program || !publicKey) {
      toast.error('Wallet not connected or program not initialized');
      return;
    }

    const dispatch = dispatches.find(d => d.id === dispatchId);
    if (!dispatch) {
      toast.error('Dispatch not found');
      return;
    }

    if (dispatch.isPaymentReleased) {
      toast.error('Payment already released, cannot revert');
      return;
    }

    // Check if dispatch is in correct status for reverting
    if (dispatch.status !== 'pending' && dispatch.status !== 'intransit') {
      toast.error('Can only revert dispatches that are pending or in transit');
      return;
    }

    try {
      setDispatchLoading(dispatchId, true);
      const numericId = parseInt(dispatchId.replace('DISP', ''));
      const senderPubkey = new PublicKey(dispatch.publicKey);
      const receiverPubkey = new PublicKey(dispatch.receiverKey);

      const [dispatchPDA] = await PublicKey.findProgramAddress(
        [
          Buffer.from("dispatch"),
          senderPubkey.toBuffer(),
          new BN(numericId).toArrayLike(Buffer, "le", 8),
        ],
        program.programId
      );

      const [senderProfilePDA] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), senderPubkey.toBuffer()],
        program.programId
      );

      const [receiverProfilePDA] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), receiverPubkey.toBuffer()],
        program.programId
      );

      const [escrowPDA] = await PublicKey.findProgramAddress(
        [Buffer.from("escrow"), new BN(numericId).toArrayLike(Buffer, "le", 8)],
        program.programId
      );

      // Check if receiver profile exists
      try {
        const receiverProfileAccount = await program.account.companyProfile.fetch(receiverProfilePDA);
        console.log('Receiver profile exists:', receiverProfileAccount);
      } catch (error) {
        console.error('Receiver profile does not exist:', error);
        toast.error('Receiver profile not found. The receiver must create a profile first.');
        return;
      }

      // Check if sender profile exists
      try {
        const senderProfileAccount = await program.account.companyProfile.fetch(senderProfilePDA);
        console.log('Sender profile exists:', senderProfileAccount);
      } catch (error) {
        console.error('Sender profile does not exist:', error);
        toast.error('Sender profile not found. Please create a profile first.');
        return;
      }

      // Check if dispatch exists
      try {
        const dispatchAccount = await program.account.dispatch.fetch(dispatchPDA);
        console.log('Dispatch exists:', dispatchAccount);
      } catch (error) {
        console.error('Dispatch does not exist:', error);
        toast.error('Dispatch not found on blockchain.');
        return;
      }

      await program.methods
        .revertDispatch()
        .accounts({
          dispatch: dispatchPDA,
          senderProfile: senderProfilePDA,
          escrow: escrowPDA,
          receiver: receiverPubkey,
          systemProgram: SystemProgram.programId,
          sender: publicKey,
        })
        .rpc();

      toast.success('Dispatch reverted successfully');
      await fetchDispatches();
    } catch (error) {
      console.error('Error reverting dispatch:', error);

      // More specific error handling
      if (error.message.includes('AccountDidNotSerialize')) {
        toast.error('Account serialization error. Please check if all required accounts exist.');
      } else if (error.message.includes('AccountNotFound')) {
        toast.error('Required account not found. Please ensure all profiles are created.');
      } else {
        toast.error('Failed to revert dispatch');
      }
    } finally {
      setDispatchLoading(dispatchId, false);
    }
  };


  const handleInitializeVehicle = async (vehicleNumber) => {
    const [vehiclePDA] = PublicKey.findProgramAddressSync(
      [Buffer.from('vehicle'), Buffer.from(vehicleNumber)],
      program.programId
    );
    try {
      await program.account.vehicleAccount.fetch(vehiclePDA);
      console.log('Vehicle account found and verified');
    } catch (error) {
      toast.error('Vehicle account not found. Please provide a valid vehicle account address.');
      await program.methods
        .initializeVehicle(vehicleNumber)
        .accounts({
          vehicleAccount: vehiclePDA,
          authority: publicKey,
          systemProgram: anchor.web3.SystemProgram.programId
        })
        .rpc();
      return vehiclePDA;
    }
    return vehiclePDA;

  };

  const handleInitializeDispatch = async () => {
    if (!program || !publicKey) {
      toast.error('Wallet not connected or program not initialized');
      return;
    }

    try {
      setLoading(true);

      // Get the vehicle account address from form data or state
      // This should be the actual PublicKey of an existing vehicle account
      const vehicleAccountAddress = await handleInitializeVehicle(formData.vehicleNumber); // You'll need this in your form

      console.log("Vehicle Account Address:", vehicleAccountAddress.toBase58());

      // Verify the vehicle account exists
      // try {
      //   await program.account.vehicleAccount.fetch(vehicleAccountAddress);
      //   console.log('Vehicle account found and verified');
      // } catch (error) {
      //   toast.error('Vehicle account not found. Please provide a valid vehicle account address.');
      //   return;
      // }

      // Get dispatch counter account (needed for dispatch PDA)
      const [counterPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('counter')],
        program.programId
      );
      const counter = await program.account.dispatchCounter.fetch(counterPDA);
      const dispatchId = counter.count.toNumber();

      // Derive the Dispatch PDA - using sender's key and counter
      const dispatchSeed = [
        Buffer.from('dispatch'),
        publicKey.toBuffer(),
        new anchor.BN(dispatchId).toArrayLike(Buffer, 'le', 8)
      ];
      const [dispatchPDA] = PublicKey.findProgramAddressSync(dispatchSeed, program.programId);

      // Sender profile PDA
      const [senderProfilePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('profile'), publicKey.toBuffer()],
        program.programId
      );

      // Receiver PublicKey and profile PDA
      const receiverPubKey = new PublicKey(formData.receiver);
      const [receiverProfilePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('profile'), receiverPubKey.toBuffer()],
        program.programId
      );

      // Registry PDA
      const [registryPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from('registry')],
        program.programId
      );

      // Calculate cost per ton in lamports
      const costPerTonSOL = parseFloat(formData.costperton);
      const totalLoadTons = parseFloat(formData.totalLoadTons);
      const costPerTonLamports = Math.floor(costPerTonSOL * anchor.web3.LAMPORTS_PER_SOL);

      await program.methods
        .initializeDispatch(
          Math.floor(totalLoadTons),
          new BN(costPerTonLamports),                   // cost_per_ton: u64 (in lamports)
          formData.driverName,                          // driver_name: String
          formData.vehicleNumber,                       // vehicle_number: String
          formData.material,                            // material: String
          parseFloat(formData.destinationLat),          // destination_lat: f64
          parseFloat(formData.destinationLng),          // destination_lng: f64
          parseFloat(formData.sourceLat),               // source_lat: f64
          parseFloat(formData.sourceLng)                // source_lng: f64
        )
        .accounts({
          dispatch: dispatchPDA,
          senderProfile: senderProfilePDA,
          receiverProfile: receiverProfilePDA,
          vehicleAccount: vehicleAccountAddress,        // Derived PDA from vehicle number
          counter: counterPDA,
          registry: registryPDA,
          sender: publicKey,
          receiver: receiverPubKey,
          systemProgram: anchor.web3.SystemProgram.programId
        })
        .rpc()
        .then((tx) => {
          console.log('Dispatch initialized:', tx);
          setTxSig(tx);
          setShowInitForm(false);
          toast.success('Dispatch initialized successfully');
          fetchDispatches();
        });

    } catch (err) {
      console.error('Failed to initialize dispatch:', err);
      toast.error(`Failed to initialize dispatch: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="min-h-screen bg-dark-gradient p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <DashboardHeader walletConnected={connected} />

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

          {connected ? (
            <>
              <DashboardStats stats={stats} />
              <div className="text-right">
                <button
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
                  onClick={() => setShowInitForm(true)}
                >
                  Initialize Dispatch
                </button>
              </div>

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
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <DispatchList
                  dispatches={dispatches}
                  onSelectDispatch={setSelectedDispatch}
                  onLockPayment={handleLockPayment}
                  onConfirmDelivery={handleConfirmDelivery}
                  onRevertDispatch={handleRevertDispatch}
                  actionLoading={actionLoading}
                  currentUserPublicKey={publicKey?.toBase58()} // Add this line
                />
                <SensorDataPanel
                  selectedDispatch={selectedDispatch}
                />
              </div>
            </>
          ) : (
            <div className="text-center text-white mt-20">
              <div className="glass-card p-8 max-w-md mx-auto">
                <h2 className="text-2xl font-bold mb-4">Welcome to Coal Dispatch Admin</h2>
                <p className="text-gray-300 mb-6">
                  Connect your Solana wallet to view and manage dispatch data on the blockchain.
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
      </div>

      <Dialog open={showInitForm} onClose={() => setShowInitForm(false)} className="relative z-50">
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm transition-opacity" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-lg border">
            <button
              onClick={() => setShowInitForm(false)}
              className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 text-xl"
            >
              &times;
            </button>

            <Dialog.Title className="text-xl font-semibold text-gray-800 mb-4 text-center">
              Initialize New Dispatch
            </Dialog.Title>

            <div className="space-y-4">
              {['receiver', 'destinationLat', 'destinationLng', 'sourceLat', 'sourceLng', 'material', 'totalLoadTons', 'costperton', 'driverName', 'vehicleNumber'].map((field) => (
                <input
                  key={field}
                  type="text"
                  placeholder={field}
                  value={(formData as any)[field]}
                  onChange={(e) => setFormData({ ...formData, [field]: e.target.value })}
                  className="w-full border border-gray-300 px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-black placeholder-gray-400"
                />
              ))}
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowInitForm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                Cancel
              </button>
              <button
                onClick={handleInitializeDispatch}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                Submit
              </button>
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>
    </>
  );
};

export default AdminDashboard;