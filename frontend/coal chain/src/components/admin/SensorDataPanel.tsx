// import React, { useEffect, useState } from 'react';
// import { motion } from 'framer-motion';
// import { AlertTriangle } from 'lucide-react';
// import { Dispatch as DispatchType } from '../../types/dispatch';
// import SensorDataTable from '../SensorDataTable';
// import { Card, CardContent } from '../ui/card';
// import { useWallet } from '@solana/wallet-adapter-react';
// import { Connection, PublicKey } from '@solana/web3.js';
// import idl from '../../idl.json';
// import * as anchor from '@project-serum/anchor';
// import { BN } from '@project-serum/anchor';


// interface SensorDataPanelProps {
//   selectedDispatch: DispatchType | null;
//   onStoreSensorData?: (dispatchId: string, weight: number, lat: number, lng: number) => Promise<void>;
// }

// const SensorDataPanel: React.FC<SensorDataPanelProps> = ({ selectedDispatch }) => {
//   const { publicKey, wallet, signTransaction, signAllTransactions, connected } = useWallet();
//   const [sensorData, setSensorData] = useState<any[]>([]);
//   const [loading, setLoading] = useState(false);

//   const programId = new PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX');
//   const network = anchor.web3.clusterApiUrl('devnet');
//   const opts: anchor.web3.ConfirmOptions = {
//     preflightCommitment: 'processed',
//   };

//   useEffect(() => {
//     if (!selectedDispatch || !publicKey || !wallet || !signTransaction || !signAllTransactions || !connected) return;

//     const connection = new Connection(network, opts.preflightCommitment);

//     const walletAdapter = {
//       publicKey,
//       signTransaction,
//       signAllTransactions,
//     };

//     const provider = new anchor.AnchorProvider(connection, walletAdapter as any, opts);
//     const programInstance = new anchor.Program(idl as anchor.Idl, programId, provider);

//     const fetchSensorData = async () => {
//       try {
//         const dispatchIdString = selectedDispatch.id; // e.g., "DISP001"

//         // Extract numeric part from "DISP001"
//         const dispatchIndex = parseInt(dispatchIdString.replace(/\D/g, ''), 10); // => 1

//         // console.log('Fetching sensor data for dispatch:', dispatchIndex);

//         const [ledgerPDA] = PublicKey.findProgramAddressSync(
//           [Buffer.from('ledger'), new BN(dispatchIndex).toArrayLike(Buffer, 'le', 8)],
//           programId
//         );

//         const accountName = 'dispatchLedger'; // matches IDL
//         const ledgerAccount = await (programInstance.account as any)[accountName].fetch(ledgerPDA);

//         if (ledgerAccount.entries) {
//           setSensorData(ledgerAccount.entries);
//         }
//       } catch (err) {
//         console.error('Sensor fetch error:', err);
//         setSensorData([]);
//       }
//     };

//     fetchSensorData(); // Initial fetch
//     const intervalId = setInterval(fetchSensorData, 5000); // Poll every 5 seconds

//     return () => clearInterval(intervalId); // Cleanup
//   }, [selectedDispatch, publicKey, wallet, connected, signTransaction, signAllTransactions]);


//   return (
//     <div className="space-y-4">
//       <motion.div
//         initial={{ opacity: 0, x: 20 }}
//         animate={{ opacity: 1, x: 0 }}
//         transition={{ delay: 0.4 }}
//       >
//         {selectedDispatch ? (
//           <div>
//             {loading && (
//               <div className="text-center py-4">
//                 <p className="text-gray-500">Loading sensor data...</p>
//               </div>
//             )}
//             <SensorDataTable
//               sensorData={sensorData}
//               className="h-fit"
//             />
//           </div>
//         ) : (
//           <Card className="glass-card border-white/10">
//             <CardContent className="text-center py-16">
//               <AlertTriangle className="w-12 h-12 mx-auto text-gray-500 mb-4" />
//               <h3 className="text-lg font-semibold text-gray-300 mb-2">No Dispatch Selected</h3>
//               <p className="text-gray-500">Click on a dispatch to view sensor data</p>
//             </CardContent>
//           </Card>
//         )}
//       </motion.div>
//     </div>
//   );
// };

// export default SensorDataPanel;


// components/SensorDataPanel.tsx (Updated)
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { Dispatch as DispatchType } from '../../types/dispatch';
import SensorDataTable from '../SensorDataTable';
import { Card, CardContent } from '../ui/card';
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, PublicKey } from '@solana/web3.js';
import idl from '../../idl.json';
import * as anchor from '@project-serum/anchor';
import { BN } from '@project-serum/anchor';
import AnomalyService from '../../utils/anomalyService';

interface SensorDataPanelProps {
  selectedDispatch: DispatchType | null;
  onStoreSensorData?: (dispatchId: string, weight: number, lat: number, lng: number) => Promise<void>;
}

const SensorDataPanel: React.FC<SensorDataPanelProps> = ({ selectedDispatch }) => {
  const { publicKey, wallet, signTransaction, signAllTransactions, connected } = useWallet();
  const [sensorData, setSensorData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [anomalyService] = useState(() => AnomalyService.getInstance());

  const programId = new PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX');
  const network = anchor.web3.clusterApiUrl('devnet');
  const opts: anchor.web3.ConfirmOptions = {
    preflightCommitment: 'processed',
  };

  useEffect(() => {
    if (!selectedDispatch || !publicKey || !wallet || !signTransaction || !signAllTransactions || !connected) return;

    const connection = new Connection(network, opts.preflightCommitment);

    const walletAdapter = {
      publicKey,
      signTransaction,
      signAllTransactions,
    };

    const provider = new anchor.AnchorProvider(connection, walletAdapter as any, opts);
    const programInstance = new anchor.Program(idl as anchor.Idl, programId, provider);

    const fetchSensorData = async () => {
      try {
        const dispatchIdString = selectedDispatch.id;
        const dispatchIndex = parseInt(dispatchIdString.replace(/\D/g, ''), 10);

        const [ledgerPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from('ledger'), new BN(dispatchIndex).toArrayLike(Buffer, 'le', 8)],
          programId
        );

        const accountName = 'dispatchLedger';
        const ledgerAccount = await (programInstance.account as any)[accountName].fetch(ledgerPDA);

        if (ledgerAccount.entries) {
          const newSensorData = ledgerAccount.entries;

          // Check for anomalies if we have previous data
          if (sensorData.length > 0 && newSensorData.length > sensorData.length) {
            const latestReading = newSensorData[newSensorData.length - 1];
            const previousReading = newSensorData[newSensorData.length - 2];

            if (previousReading && latestReading) {
              await anomalyService.checkAndRecordAnomaly(
                selectedDispatch.id,
                latestReading.weight,
                previousReading.weight,
                selectedDispatch.status,
                'sender@example.com', // Replace with actual sender email from selectedDispatch
                'receiver@example.com', // Replace with actual receiver email from selectedDispatch
                selectedDispatch
              );
            }
          }

          setSensorData(newSensorData);
        }
      } catch (err) {
        console.error('Sensor fetch error:', err);
        setSensorData([]);
      }
    };

    fetchSensorData();
    const intervalId = setInterval(fetchSensorData, 5000);

    return () => clearInterval(intervalId);
  }, [selectedDispatch, publicKey, wallet, connected, signTransaction, signAllTransactions, sensorData.length, anomalyService]);

  return (
    <div className="space-y-4">
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.4 }}
      >
        {selectedDispatch ? (
          <div>
            {loading && (
              <div className="text-center py-4">
                <p className="text-gray-500">Loading sensor data...</p>
              </div>
            )}
            <SensorDataTable
              sensorData={sensorData}
              dispatchStatus={selectedDispatch.status}
              dispatchId={selectedDispatch.id}
              className="h-fit"
            />
          </div>
        ) : (
          <Card className="glass-card border-white/10">
            <CardContent className="text-center py-16">
              <AlertTriangle className="w-12 h-12 mx-auto text-gray-500 mb-4" />
              <h3 className="text-lg font-semibold text-gray-300 mb-2">No Dispatch Selected</h3>
              <p className="text-gray-500">Click on a dispatch to view sensor data</p>
            </CardContent>
          </Card>
        )}
      </motion.div>
    </div>
  );
};

export default SensorDataPanel;