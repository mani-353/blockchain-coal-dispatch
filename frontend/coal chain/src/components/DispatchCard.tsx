// src/components/DispatchCard.tsx
import React from 'react';
import { motion } from 'framer-motion';
import { Truck, MapPin, Clock, Weight, Shield, AlertCircle, CheckCircle, Lock, RotateCcw, DollarSign } from 'lucide-react';
import { Dispatch } from '../types/dispatch';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

interface DispatchCardProps {
  dispatch: Dispatch;
  onClick?: () => void;
  onLockPayment?: (dispatchId: string) => void;
  onConfirmDelivery?: (dispatchId: string) => void;
  onRevertDispatch?: (dispatchId: string) => void;
  loading?: boolean;
  actionLoading?: { [key: string]: boolean };
  currentUserPublicKey?: string; // Add this to determine user permissions
}

const DispatchCard: React.FC<DispatchCardProps> = ({
  dispatch,
  onClick,
  onLockPayment,
  onConfirmDelivery,
  onRevertDispatch,
  loading = false,
  actionLoading = {},
  currentUserPublicKey
}) => {
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'pending':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'intransit':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'delivered':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'cancelled':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const getStatusDisplay = (status: string) => {
    switch (status.toLowerCase()) {
      case 'intransit':
        return 'IN TRANSIT';
      default:
        return status.toUpperCase();
    }
  };

  const formatDate = (timestamp: number) => {
    try {
      return new Date(timestamp).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return 'Invalid Date';
    }
  };

  const formatPrice = (price: number) => {
    return `${price.toFixed(4)} SOL`;
  };

  const handleActionClick = (e: React.MouseEvent, action: () => void) => {
    e.stopPropagation();
    if (!loading && !actionLoading[dispatch.id]) {
      action();
    }
  };

  // Check user permissions
  const isCurrentUserSender = dispatch.isCurrentUserSender || dispatch.publicKey === currentUserPublicKey;
  const isCurrentUserReceiver = dispatch.isCurrentUserReceiver || dispatch.receiverKey === currentUserPublicKey;

  // Determine which buttons to show based on status and user permissions
  const getActionButtons = () => {
    const buttons = [];
    const status = dispatch.status.toLowerCase();
    const isActionLoading = actionLoading[dispatch.id] || loading;

    // LOCK PAYMENT: Only receiver can lock payment on PENDING
    if (status === 'pending') {
      if (isCurrentUserReceiver && onLockPayment) {
        buttons.push(
          <button
            key="lock-payment"
            onClick={(e) => handleActionClick(e, () => onLockPayment(dispatch.id))}
            disabled={isActionLoading}
            className="flex-1 bg-purple-600/20 border border-purple-500/30 text-purple-400 px-3 py-2 rounded-lg text-sm hover:bg-purple-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isActionLoading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-purple-400"></div>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Lock Payment
              </>
            )}
          </button>
        );
      }
      // Sender sees NO buttons on pending, so return buttons here
      return buttons;
    }

    // IN-TRANSIT (or intransit)
    if (status === 'intransit') {
      // RECEIVER: Confirm Delivery and Process Refund (if payment not released)
      if (isCurrentUserReceiver) {
        if (onConfirmDelivery) {
          buttons.push(
            <button
              key="confirm-delivery"
              onClick={(e) => handleActionClick(e, () => onConfirmDelivery(dispatch.id))}
              disabled={isActionLoading}
              className="flex-1 bg-green-600/20 border border-green-500/30 text-green-400 px-3 py-2 rounded-lg text-sm hover:bg-green-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isActionLoading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-green-400"></div>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  Confirm Delivery
                </>
              )}
            </button>
          );
        }
      }

      // SENDER: Revert Dispatch only if payment NOT released
      if (isCurrentUserSender && onRevertDispatch && !dispatch.isPaymentReleased) {
        buttons.push(
          <button
            key="revert-dispatch"
            onClick={(e) => handleActionClick(e, () => onRevertDispatch(dispatch.id))}
            disabled={isActionLoading || dispatch.isPaymentReleased}
            className="flex-1 bg-orange-600/20 border border-orange-500/30 text-orange-400 px-3 py-2 rounded-lg text-sm hover:bg-orange-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isActionLoading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-400"></div>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" />
                Revert Dispatch
              </>
            )}
          </button>
        );
      }
      return buttons;
    }

    // CANCELLED - sender can see revert? Or none? You said if revert, status becomes cancelled
    // Possibly no buttons after cancelled?

    // DELIVERED status - no buttons or any other buttons depending on flow (not specified)

    return buttons;
  };


  const actionButtons = getActionButtons();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.02 }}
      transition={{ duration: 0.2 }}
      className="relative"
    >
      <Card
        className="glass-card hover:bg-white/10 transition-all duration-300 cursor-pointer border-white/10 hover:border-solana-purple/30 relative overflow-hidden"
        onClick={onClick}
      >
        {/* Loading overlay */}
        {(loading || actionLoading[dispatch.id]) && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10 rounded-lg">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-solana-purple"></div>
          </div>
        )}

        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <CardTitle className="text-lg font-semibold text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-solana-purple" />
              {dispatch.id}
            </CardTitle>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Badge className={`${getStatusColor(dispatch.status)} border text-xs px-2 py-1`}>
                {getStatusDisplay(dispatch.status)}
              </Badge>
              {/* Blockchain validation indicators */}
              <div className="flex items-center gap-1">
                {dispatch.gpsConfirmed && (
                  <div className="w-2 h-2 bg-green-400 rounded-full" title="GPS Confirmed" />
                )}
                {dispatch.loadValidated && (
                  <div className="w-2 h-2 bg-blue-400 rounded-full" title="Load Validated" />
                )}
                {dispatch.isPaymentReleased && (
                  <div className="w-2 h-2 bg-purple-400 rounded-full" title="Payment Released" />
                )}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-300">
                <MapPin className="w-4 h-4 text-solana-green flex-shrink-0" />
                <span className="text-sm truncate">
                  From: {dispatch.origin.address}
                </span>
              </div>
              <div className="flex items-center gap-2 text-gray-300">
                <MapPin className="w-4 h-4 text-red-400 flex-shrink-0" />
                <span className="text-sm truncate">
                  To: {dispatch.destination.address}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-gray-300">
                <Weight className="w-4 h-4 text-web3-blue flex-shrink-0" />
                <span className="text-sm">{dispatch.quantity} tons of {dispatch.coalType}</span>
              </div>
              <div className="flex items-center gap-2 text-gray-300">
                <Clock className="w-4 h-4 text-web3-cyan flex-shrink-0" />
                <span className="text-sm">
                  ETA: {formatDate(dispatch.estimatedDelivery)}
                </span>
              </div>
            </div>
          </div>

          {/* Current Location */}
          {dispatch.currentLocation && (dispatch.status.toLowerCase() === 'intransit') && (
            <div className="bg-white/5 rounded-lg p-3 border border-white/10">
              <div className="flex items-center gap-2 text-sm text-gray-300">
                <MapPin className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                <span className="truncate">Current: {dispatch.currentLocation.address}</span>
              </div>
            </div>
          )}

          {/* Sensor Data Summary */}
          {dispatch.sensorData && dispatch.sensorData.length > 0 && (
            <div className="bg-web3-blue/10 rounded-lg p-3 border border-web3-blue/30">
              <div className="flex items-center gap-2 text-sm">
                <Shield className="w-4 h-4 text-web3-blue flex-shrink-0" />
                <span className="text-web3-blue">
                  {dispatch.sensorData.length} sensor readings recorded
                </span>
              </div>
              <div className="text-xs text-gray-400 mt-1">
                Latest weight: {dispatch.sensorData[dispatch.sensorData.length - 1]?.weight.toFixed(2)} tons
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-white/10">
            <div className="flex justify-between items-start mb-3">
              <div className="text-sm flex-1 min-w-0">
                <div className="text-gray-400 truncate">Driver: <span className="text-white">{dispatch.driver}</span></div>
                <div className="text-gray-400 truncate">Vehicle: <span className="text-white">{dispatch.vehicleId}</span></div>
                <div className="text-gray-400 truncate">Customer: <span className="text-white">{dispatch.customer}</span></div>
              </div>
              <div className="text-right flex-shrink-0 ml-4">
                <div className="text-sm font-medium text-solana-green">
                  {formatPrice(dispatch.price)}
                </div>
                <div className="text-xs text-gray-400">
                  Created: {formatDate(dispatch.createdAt)}
                </div>
              </div>
            </div>

            {/* Action Buttons - Fixed layout to prevent overlapping */}
            {actionButtons.length > 0 && (
              <div className="mt-4 space-y-2">
                {actionButtons.length <= 2 ? (
                  <div className="flex gap-2">
                    {actionButtons}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {actionButtons}
                  </div>
                )}
              </div>
            )}

            {/* Validation Status */}
            <div className="flex items-center gap-4 mt-4 text-xs flex-wrap">
              <div className={`flex items-center gap-1 ${dispatch.gpsConfirmed ? 'text-green-400' : 'text-gray-500'}`}>
                <div className={`w-2 h-2 rounded-full ${dispatch.gpsConfirmed ? 'bg-green-400' : 'bg-gray-500'}`} />
                GPS Verified
              </div>
              <div className={`flex items-center gap-1 ${dispatch.loadValidated ? 'text-green-400' : 'text-gray-500'}`}>
                <div className={`w-2 h-2 rounded-full ${dispatch.loadValidated ? 'bg-green-400' : 'bg-gray-500'}`} />
                Load Verified
              </div>
              <div className={`flex items-center gap-1 ${dispatch.isPaymentReleased ? 'text-purple-400' : 'text-gray-500'}`}>
                <div className={`w-2 h-2 rounded-full ${dispatch.isPaymentReleased ? 'bg-purple-400' : 'bg-gray-500'}`} />
                Payment Released
              </div>
            </div>

            {/* User Role Indicator */}
            <div className="flex items-center gap-2 mt-2 text-xs">
              {isCurrentUserSender && (
                <span className="bg-blue-500/20 text-blue-400 px-2 py-1 rounded border border-blue-500/30">
                  Sender
                </span>
              )}
              {isCurrentUserReceiver && (
                <span className="bg-green-500/20 text-green-400 px-2 py-1 rounded border border-green-500/30">
                  Receiver
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default DispatchCard;