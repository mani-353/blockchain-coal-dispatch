// // src/components/SensorDataTable.tsx
// import React from 'react';
// import { motion } from 'framer-motion';
// import { Activity, Thermometer, Weight, MapPin, Clock } from 'lucide-react';
// import { SensorEntry } from '../types/dispatch';
// import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
// import { Badge } from './ui/badge';

// interface SensorDataTableProps {
//   sensorData: SensorEntry[];
//   className?: string;
// }

// const SensorDataTable: React.FC<SensorDataTableProps> = ({ sensorData, className = '' }) => {
//   const latestData = sensorData[sensorData.length - 1];
//   const previousData = sensorData[sensorData.length - 2];

//   const getChangeIndicator = (current: number, previous: number) => {
//     if (!previous) return null;
//     const change = current - previous;
//     const isIncrease = change > 0;
//     return (
//       <span className={`text-xs ${isIncrease ? 'text-green-400' : 'text-red-400'}`}>
//         {isIncrease ? '↗' : '↘'} {Math.abs(change).toFixed(1)}
//       </span>
//     );
//   };

//   return (
//     <Card className={`glass-card border-white/10 ${className}`}>
//       <CardHeader>
//         <CardTitle className="text-white flex items-center gap-2">
//           <Activity className="w-5 h-5 text-solana-green" />
//           Live Sensor Data
//           <Badge className="bg-green-500/20 text-green-400 border-green-500/30 ml-auto">
//             LIVE
//           </Badge>
//         </CardTitle>
//       </CardHeader>

//       <CardContent>
//         {latestData ? (
//           <div className="space-y-4">
//             {/* Current readings */}
//             <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
//               <motion.div
//                 initial={{ scale: 0.95 }}
//                 animate={{ scale: 1 }}
//                 className="glass-card p-4 space-y-2"
//               >
//                 <div className="flex items-center justify-between">
//                   <div className="flex items-center gap-2">
//                     <Weight className="w-4 h-4 text-web3-blue" />
//                     <span className="text-sm text-gray-400">Weight</span>
//                   </div>
//                   {previousData && getChangeIndicator(latestData.weight, previousData.weight)}
//                 </div>
//                 <div className="text-xl font-bold text-white">
//                   {latestData.weight.toFixed(1)} <span className="text-sm text-gray-400">tons</span>
//                 </div>
//               </motion.div>

//               <motion.div
//                 initial={{ scale: 0.95 }}
//                 animate={{ scale: 1 }}
//                 transition={{ delay: 0.2 }}
//                 className="glass-card p-4 space-y-2"
//               >
//                 <div className="flex items-center gap-2">
//                   <Clock className="w-4 h-4 text-web3-cyan" />
//                   <span className="text-sm text-gray-400">Last Update</span>
//                 </div>
//                 <div className="text-sm text-white">
//                   {new Date(latestData.timestamp * 1000).toLocaleTimeString()
//                   }
//                 </div>
//               </motion.div>
//             </div>

//             <div className="glass-card p-4">
//               <div className="flex items-center gap-2 mb-2">
//                 <MapPin className="w-4 h-4 text-solana-green" />
//                 <span className="text-sm text-gray-400">Current Location</span>
//               </div>
//               <div className="text-white">
//                 <div className="text-sm">
//                   Lat: {latestData.latitude.toFixed(6)}, Lng: {latestData.longitude.toFixed(6)}
//                 </div>
//               </div>
//             </div>


//             {/* Historical data */}
//             <div className="space-y-2">
//               <h4 className="text-sm font-medium text-gray-300">Recent Readings</h4>
//               <div className="max-h-40 overflow-y-auto space-y-2">
//                 {sensorData.slice(-5).reverse().map((data, index) => (
//                   <motion.div
//                     key={data.timestamp}
//                     initial={{ opacity: 0, x: -20 }}
//                     animate={{ opacity: 1, x: 0 }}
//                     transition={{ delay: index * 0.1 }}
//                     className="glass-card p-3 text-xs"
//                   >
//                     <div className="flex justify-between items-center">
//                       <span className="text-gray-400">
//                         {new Date(latestData.timestamp * 1000).toLocaleTimeString()
//                         }
//                       </span>
//                       <div className="flex gap-4 text-white">
//                         <span>{data.weight.toFixed(1)}t</span>
//                       </div>
//                     </div>
//                   </motion.div>
//                 ))}
//               </div>
//             </div>
//           </div>
//         ) : (
//           <div className="text-center py-8 text-gray-400">
//             <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
//             <p>No sensor data available</p>
//           </div>
//         )}
//       </CardContent>
//     </Card>
//   );
// };

// export default SensorDataTable;



// components/SensorDataTable.tsx (Updated)
// components/SensorDataTable.tsx (Fixed Version)
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Activity, Thermometer, Weight, MapPin, Clock, AlertTriangle } from 'lucide-react';
import { SensorEntry } from '../types/dispatch';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import AnomalyService from '../utils/anomalyService';

interface SensorDataTableProps {
  sensorData: SensorEntry[];
  dispatchStatus: string;
  dispatchId: string;
  senderEmail?: string;  // Add these props
  receiverEmail?: string;
  dispatchDetails?: any;
  className?: string;
}

const SensorDataTable: React.FC<SensorDataTableProps> = ({
  sensorData,
  dispatchStatus,
  dispatchId,
  senderEmail = 'nandikollamanikanta586@gmail.com',  // Default values for testing
  receiverEmail = 'n200731@rguktn.acin',
  dispatchDetails = {},
  className = ''
}) => {
  const [anomalyHistory, setAnomalyHistory] = useState<any[]>([]);
  const [anomalyService] = useState(() => AnomalyService.getInstance());
  const [isProcessing, setIsProcessing] = useState(false);

  const latestData = sensorData[sensorData.length - 1];
  const previousData = sensorData[sensorData.length - 2];

  // 🔥 THIS IS THE KEY FIX - Actually trigger anomaly detection
  useEffect(() => {
    const checkForAnomalies = async () => {
      console.log('🔄 SensorDataTable: New sensor data received');
      console.log(`📊 Total sensor entries: ${sensorData.length}`);

      if (sensorData.length < 2) {
        console.log('⏭️ Not enough data points for anomaly detection');
        return;
      }

      const currentReading = sensorData[sensorData.length - 1];
      const previousReading = sensorData[sensorData.length - 2];

      console.log('🔍 Anomaly Check Parameters:');
      console.log(`   - Dispatch ID: ${dispatchId}`);
      console.log(`   - Current Weight: ${currentReading.weight}`);
      console.log(`   - Previous Weight: ${previousReading.weight}`);
      console.log(`   - Dispatch Status: ${dispatchStatus}`);
      console.log(`   - Sender Email: ${senderEmail}`);
      console.log(`   - Receiver Email: ${receiverEmail}`);

      if (dispatchStatus === 'intransit' && !isProcessing) {
        setIsProcessing(true);

        try {
          const anomalyDetected = await anomalyService.checkAndRecordAnomaly(
            dispatchId,
            currentReading.weight,
            previousReading.weight,
            dispatchStatus,
            senderEmail,
            receiverEmail,
            {
              origin: dispatchDetails.origin || { address: 'Unknown Origin' },
              destination: dispatchDetails.destination || { address: 'Unknown Destination' },
              coalType: dispatchDetails.coalType || 'Unknown',
              quantity: dispatchDetails.quantity || 0,
              status: dispatchStatus,
              driver: dispatchDetails.driver || 'Unknown Driver',
              vehicleId: dispatchDetails.vehicleId || 'Unknown Vehicle',
              price: dispatchDetails.price || 0
            }
          );

          if (anomalyDetected) {
            console.log('🚨 ANOMALY DETECTED AND PROCESSED!');
            // Update the anomaly history after detection
            const updatedHistory = anomalyService.getAnomalyHistory(dispatchId);
            setAnomalyHistory(updatedHistory);
          }
        } catch (error) {
          console.error('❌ Error during anomaly detection:', error);
        } finally {
          setIsProcessing(false);
        }
      }
    };

    checkForAnomalies();
  }, [sensorData, dispatchStatus, dispatchId, senderEmail, receiverEmail, dispatchDetails, anomalyService, isProcessing]);

  // Update anomaly history when component mounts or dispatch changes
  useEffect(() => {
    if (dispatchId) {
      const history = anomalyService.getAnomalyHistory(dispatchId);
      setAnomalyHistory(history);
      console.log(`📈 Loaded ${history.length} existing anomalies for dispatch ${dispatchId}`);
    }
  }, [dispatchId, anomalyService]);

  const getChangeIndicator = (current: number, previous: number) => {
    if (!previous) return null;
    const change = current - previous;
    const isIncrease = change > 0;
    const isAnomaly = Math.abs(change) > 5;

    return (
      <span className={`text-xs flex items-center gap-1 ${isAnomaly
        ? 'text-red-500 font-bold animate-pulse'
        : isIncrease
          ? 'text-green-400'
          : 'text-red-400'
        }`}>
        {isAnomaly && <AlertTriangle className="w-3 h-3" />}
        {isIncrease ? '↗' : '↘'} {Math.abs(change).toFixed(1)}
        {isAnomaly && ' ANOMALY'}
      </span>
    );
  };

  const getStatusBadge = () => {
    const statusColors = {
      pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
      intransit: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      delivered: 'bg-green-500/20 text-green-400 border-green-500/30',
      cancelled: 'bg-red-500/20 text-red-400 border-red-500/30'
    };

    return (
      <Badge className={statusColors[dispatchStatus as keyof typeof statusColors] || statusColors.pending}>
        {dispatchStatus.toUpperCase()}
      </Badge>
    );
  };

  const getAnomalyDetectionStatus = () => {
    const isActive = dispatchStatus === 'intransit';
    return (
      <Badge className={isActive
        ? 'bg-green-500/20 text-green-400 border-green-500/30'
        : 'bg-gray-500/20 text-gray-400 border-gray-500/30'
      }>
        ANOMALY DETECTION {isActive ? 'ON' : 'OFF'}
      </Badge>
    );
  };

  return (
    <Card className={`glass-card border-white/10 ${className}`}>
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2 flex-wrap">
          <Activity className="w-5 h-5 text-solana-green" />
          Live Sensor Data
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
            LIVE
          </Badge>
          {getStatusBadge()}
          {getAnomalyDetectionStatus()}
          {isProcessing && (
            <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30">
              PROCESSING...
            </Badge>
          )}
        </CardTitle>
      </CardHeader>

      <CardContent>
        {latestData ? (
          <div className="space-y-4">
            {/* Anomaly Alert */}
            {anomalyHistory.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-red-500/10 border border-red-500/30 rounded-lg p-4"
              >
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                  <span className="text-red-400 font-semibold">Weight Anomalies Detected</span>
                </div>
                <p className="text-sm text-red-300 mb-2">
                  {anomalyHistory.length} anomal{anomalyHistory.length === 1 ? 'y' : 'ies'} detected for this dispatch.
                </p>
                <div className="text-xs text-red-400">
                  Latest: {anomalyHistory[0] && new Date(anomalyHistory[0].timestamp).toLocaleString()}
                </div>
              </motion.div>
            )}

            {/* Current readings */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <motion.div
                initial={{ scale: 0.95 }}
                animate={{ scale: 1 }}
                className="glass-card p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Weight className="w-4 h-4 text-web3-blue" />
                    <span className="text-sm text-gray-400">Weight</span>
                  </div>
                  {previousData && getChangeIndicator(latestData.weight, previousData.weight)}
                </div>
                <div className="text-xl font-bold text-white">
                  {latestData.weight.toFixed(1)} <span className="text-sm text-gray-400">tons</span>
                </div>
              </motion.div>

              <motion.div
                initial={{ scale: 0.95 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2 }}
                className="glass-card p-4 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-web3-cyan" />
                  <span className="text-sm text-gray-400">Last Update</span>
                </div>
                <div className="text-sm text-white">
                  {new Date(latestData.timestamp * 1000).toLocaleTimeString()}
                </div>
              </motion.div>

              <motion.div
                initial={{ scale: 0.95 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.3 }}
                className="glass-card p-4 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-400" />
                  <span className="text-sm text-gray-400">Monitoring</span>
                </div>
                <div className="text-sm text-white">
                  {dispatchStatus === 'intransit' ? 'Active' : 'Inactive'}
                </div>
              </motion.div>
            </div>

            <div className="glass-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <MapPin className="w-4 h-4 text-solana-green" />
                <span className="text-sm text-gray-400">Current Location</span>
              </div>
              <div className="text-white">
                <div className="text-sm">
                  Lat: {latestData.latitude.toFixed(6)}, Lng: {latestData.longitude.toFixed(6)}
                </div>
              </div>
            </div>

            {/* Historical data */}
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-gray-300">Recent Readings</h4>
              <div className="max-h-40 overflow-y-auto space-y-2">
                {sensorData.slice(-5).reverse().map((data, index) => {
                  const prevIndex = sensorData.length - 2 - index;
                  const prevData = prevIndex >= 0 ? sensorData[prevIndex] : null;
                  const hasAnomaly = prevData && Math.abs(data.weight - prevData.weight) > 5;

                  return (
                    <motion.div
                      key={data.timestamp}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className={`glass-card p-3 text-xs ${hasAnomaly ? 'border-red-500/50 bg-red-500/5' : ''}`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-gray-400">
                          {new Date(data.timestamp * 1000).toLocaleTimeString()}
                        </span>
                        <div className="flex gap-4 text-white items-center">
                          <span>{data.weight.toFixed(1)}t</span>
                          {hasAnomaly && (
                            <AlertTriangle className="w-3 h-3 text-red-400" />
                          )}
                          {prevData && (
                            <span className="text-xs text-gray-500">
                              Δ{Math.abs(data.weight - prevData.weight).toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Debug Info (remove in production) */}
            <div className="glass-card p-3 border-dashed border-gray-600">
              <div className="text-xs text-gray-500 space-y-1">
                <div>Debug: Dispatch ID: {dispatchId}</div>
                <div>Debug: Status: {dispatchStatus}</div>
                <div>Debug: Anomalies Recorded: {anomalyHistory.length}</div>
                <div>Debug: Sensor Points: {sensorData.length}</div>
                <div>Debug: Processing: {isProcessing ? 'Yes' : 'No'}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-8 text-gray-400">
            <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No sensor data available</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SensorDataTable;
