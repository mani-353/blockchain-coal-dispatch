// src/components/LiveMap.tsx
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Truck, Navigation, Zap, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { useAnchorWallet, useConnection } from '@solana/wallet-adapter-react';
import { AnchorProvider, BN, Program } from '@project-serum/anchor';
import { PublicKey } from '@solana/web3.js';
import idl from '../idl.json';
import { SensorEntry } from '@/types/dispatch';

interface LiveMapProps {
  dispatchId: number;
  className?: string;
}

const PROGRAM_ID = new PublicKey("HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX");

const LiveMap: React.FC<LiveMapProps> = ({ dispatchId, className = '' }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const wallet = useAnchorWallet();
  const { connection } = useConnection();

  const [dispatch, setDispatch] = useState<any>(null);
  const [sensorData, setSensorData] = useState<SensorEntry[]>([]);
  const [truckPosition, setTruckPosition] = useState({ x: 10, y: 50 });
  const [isMoving, setIsMoving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getProgram = (): Program => {
    const provider = new AnchorProvider(connection, wallet!, {});
    return new Program(idl as any, PROGRAM_ID, provider);
  };

  const fetchDispatchAndSensorData = async () => {
    if (!wallet) return;
    try {
      const program = getProgram();

      const idBuffer = Buffer.alloc(8);
      idBuffer.writeBigUInt64LE(BigInt(dispatchId));

      const [dispatchPda] = await PublicKey.findProgramAddress(
        [Buffer.from("dispatch"), wallet.publicKey.toBuffer(), idBuffer],
        PROGRAM_ID
      );

      const dispatchAccount = await program.account.dispatch.fetch(dispatchPda);
      setDispatch(dispatchAccount);

      const [ledgerPda] = await PublicKey.findProgramAddress(
        [Buffer.from("ledger"), idBuffer],
        PROGRAM_ID
      );

      const ledgerAccount = await program.account.dispatchLedger.fetch(ledgerPda);

      const entries: SensorEntry[] = (ledgerAccount.entries || []).map((entry: any) => ({
        timestamp: parseInt(entry.timestamp.toString()) * 1000,
        weight: entry.weight,
        latitude: entry.latitude,
        longitude: entry.longitude,
      }));

      setSensorData(entries);
      setLoading(false);
    } catch (err) {
      console.error("Fetch error:", err);
      setError("Failed to fetch dispatch or sensor data.");
      setLoading(false);
    }
  };

  const calculateTruckPosition = () => {
    if (!dispatch || !sensorData.length) return;

    const latestSensor = sensorData[sensorData.length - 1];
    const destinationReached =
      Math.abs(latestSensor.latitude - dispatch.destinationLat) < 0.001 &&
      Math.abs(latestSensor.longitude - dispatch.destinationLng) < 0.001;

    if (destinationReached) {
      setTruckPosition({ x: 90, y: 50 });
      setIsMoving(false);
    } else {
      const totalDistance = Math.sqrt(
        Math.pow(dispatch.destinationLat - latestSensor.latitude, 2) +
        Math.pow(dispatch.destinationLng - latestSensor.longitude, 2)
      );
      const progress = Math.min(90, Math.max(10, (1 - totalDistance) * 90));
      setTruckPosition({
        x: progress,
        y: 50 + Math.sin(progress / 10) * 10,
      });
      setIsMoving(dispatch.status?.inTransit || false);
    }
  };

  useEffect(() => {
    if (wallet) {
      fetchDispatchAndSensorData();

      const interval = setInterval(fetchDispatchAndSensorData, 10000);
      return () => clearInterval(interval);
    }
  }, [wallet, dispatchId]);

  useEffect(() => {
    calculateTruckPosition();
  }, [sensorData, dispatch]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isMoving) {
        setTruckPosition((prev) => ({
          x: prev.x,
          y: 50 + Math.sin(prev.x / 10) * 10,
        }));
      }
    }, 500);
    return () => clearInterval(interval);
  }, [isMoving]);

  const getStatusFromEnum = (status: any) => {
    if (!status) return 'pending';
    if (status.pending) return 'pending';
    if (status.inTransit) return 'intransit';
    if (status.delivered) return 'delivered';
    if (status.failed) return 'failed';
    if (status.cancelled) return 'cancelled';
    return 'pending';
  };

  const currentStatus = dispatch ? getStatusFromEnum(dispatch.status) : 'pending';
  const progress = currentStatus === 'delivered' ? 100 :
    currentStatus === 'intransit' ? (truckPosition.x / 90) * 100 : 0;

  // --- Render UI ---
  if (loading) {
    return (
      <Card className={`glass-card border-white/10 ${className}`}>
        <CardContent className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-solana-green"></div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className={`glass-card border-white/10 ${className}`}>
        <CardContent className="flex items-center justify-center h-64">
          <div className="text-center text-red-400">
            <AlertCircle className="w-8 h-8 mx-auto mb-2" />
            <p>{error}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={`glass-card border-white/10 ${className}`}>
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <Navigation className="w-5 h-5 text-solana-green" />
          Live Tracking - Dispatch #{dispatch?.id.toString()}
          {isMoving && <Zap className="w-4 h-4 text-yellow-400 animate-pulse" />}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div
          ref={mapRef}
          className="relative h-64 bg-gradient-to-br from-gray-800 to-gray-900 rounded-lg overflow-hidden border border-white/10"
        >
          {/* Route Line */}
          <div className="absolute top-1/2 left-4 right-4 h-1 bg-gradient-to-r from-solana-green via-web3-blue to-solana-purple rounded-full transform -translate-y-1/2">
            <div
              className="h-full bg-gradient-to-r from-solana-green to-web3-blue rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Markers */}
          <div className="absolute left-4 top-1/2 transform -translate-y-1/2">
            <div className="w-4 h-4 bg-solana-green rounded-full border-2 border-white animate-pulse" />
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 text-xs text-gray-300">
              Origin
            </div>
          </div>

          <div className="absolute right-4 top-1/2 transform -translate-y-1/2">
            <div className="w-4 h-4 bg-solana-purple rounded-full border-2 border-white animate-pulse" />
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 text-xs text-gray-300">
              Destination
            </div>
            <div className="absolute -bottom-16 left-1/2 transform -translate-x-1/2 text-xs text-gray-400">
              {dispatch?.destinationLat.toFixed(4)}, {dispatch?.destinationLng.toFixed(4)}
            </div>
          </div>

          {/* Truck */}
          <motion.div
            className="absolute transform -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${Math.max(6, Math.min(94, 6 + truckPosition.x))}%`,
              top: `${truckPosition.y}%`,
            }}
            animate={{
              rotate: isMoving ? [0, 2, -2, 0] : 0,
            }}
            transition={{
              duration: 1,
              repeat: isMoving ? Infinity : 0,
            }}
          >
            <div className="relative">
              <Truck className="w-6 h-6 text-yellow-400 drop-shadow-lg" />
              {isMoving && (
                <div className="absolute inset-0 w-6 h-6 bg-yellow-400/30 rounded-full animate-ping" />
              )}
            </div>
          </motion.div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-4 text-sm">
          <div className="glass-card p-3">
            <div className="text-gray-400">Progress</div>
            <div className="text-white font-semibold">{Math.round(progress)}%</div>
          </div>
          <div className="glass-card p-3">
            <div className="text-gray-400">Status</div>
            <div className="text-white font-semibold capitalize">
              {currentStatus.replace('-', ' ')}
            </div>
          </div>
          <div className="glass-card p-3">
            <div className="text-gray-400">Load</div>
            <div className="text-white font-semibold">{dispatch?.totalLoadTons} tons</div>
          </div>
        </div>

        {sensorData.length > 0 && (
          <div className="mt-4 glass-card p-3">
            <div className="text-gray-400 text-sm">Last GPS Update</div>
            <div className="text-white text-sm">
              {new Date(sensorData[sensorData.length - 1].timestamp).toLocaleTimeString()}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default LiveMap;
