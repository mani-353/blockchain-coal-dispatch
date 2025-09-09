// src/components/NotificationBell.tsx
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, X, AlertTriangle, CheckCircle, Info, Clock } from 'lucide-react';
import { Card, CardContent } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { useAnchorWallet, useConnection } from '@solana/wallet-adapter-react';
import { Program, AnchorProvider, web3 } from '@project-serum/anchor';
import { PublicKey } from '@solana/web3.js';
import idl from '../idl.json';

interface Notification {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  dispatchId?: number;
  sender?: string;
}

const PROGRAM_ID = new PublicKey("HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX");

const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const wallet = useAnchorWallet();
  const { connection } = useConnection();

  // Initialize program
  const getProgram = (wallet: any, connection: any) => {
    const provider = new AnchorProvider(connection, wallet, {});
    return new Program(idl as any, PROGRAM_ID, provider);
  };

  // Helper function to safely convert dispatchId to number
  const safeParseDispatchId = (dispatchId: any): number | undefined => {
    if (typeof dispatchId === 'number') return dispatchId;
    if (typeof dispatchId === 'string') return parseInt(dispatchId, 10);
    if (typeof dispatchId === 'object' && dispatchId !== null) {
      // If it's an object, try to extract a numeric value
      // This might happen with BN (BigNumber) objects from Anchor
      if (dispatchId.toNumber && typeof dispatchId.toNumber === 'function') {
        return dispatchId.toNumber();
      }
      if (dispatchId.toString && typeof dispatchId.toString === 'function') {
        const parsed = parseInt(dispatchId.toString(), 10);
        return isNaN(parsed) ? undefined : parsed;
      }
    }
    return undefined;
  };

  // Helper function to safely render any value as string
  const safeRenderValue = (value: any): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (typeof value === 'object') {
      // Handle BN objects or other complex objects
      if (value.toString && typeof value.toString === 'function') {
        return value.toString();
      }
      if (value.toNumber && typeof value.toNumber === 'function') {
        return value.toNumber().toString();
      }
      return JSON.stringify(value);
    }
    return String(value);
  };

  // Fetch company profile and notifications
  const fetchNotifications = async () => {
    try {
      const program = getProgram(wallet, connection);
      if (!program || !wallet) return;

      // Get company profile PDA
      const [profilePda] = await PublicKey.findProgramAddress(
        [Buffer.from("profile"), wallet.publicKey.toBuffer()],
        PROGRAM_ID
      );

      const profile = await program.account.companyProfile.fetch(profilePda);

      // ✅ Fetch on-chain notifications array with safe parsing
      const rawNotifications: Notification[] = ((profile as any).notifications || []).map((notif: any, index: number) => {
        const dispatchId = safeParseDispatchId(notif.dispatchId);
        const message = safeRenderValue(notif.message);
        const timestamp = typeof notif.timestamp === 'number' ? notif.timestamp * 1000 : Date.now();

        return {
          id: `notif-${dispatchId || index}-${index}`,
          type: getNotificationType(message),
          title: getNotificationTitle(message),
          message: message,
          timestamp: timestamp,
          read: false,
          dispatchId: dispatchId,
          sender: notif.sender?.toBase58?.() || safeRenderValue(notif.sender),
        };
      });

      const allNotifications = rawNotifications
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 20); // Optional: latest 20 only

      setNotifications(allNotifications);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      setLoading(false);
    }
  };

  // Fetch notifications based on dispatch statuses
  const fetchDispatchNotifications = async (dispatchIds: number[]): Promise<Notification[]> => {
    const program = getProgram(wallet, connection);
    if (!program || !wallet) return [];

    const notifications: Notification[] = [];

    for (const dispatchId of dispatchIds.slice(-10)) { // Check latest 10 dispatches
      try {
        const [dispatchPda] = await PublicKey.findProgramAddress(
          [Buffer.from("dispatch"), wallet.publicKey.toBuffer(), Buffer.from(dispatchId.toString())],
          PROGRAM_ID
        );

        const dispatch = await program.account.dispatch.fetch(dispatchPda);

        // Generate notifications based on dispatch status
        const dispatchStatus = (dispatch as any).status;

        if (dispatchStatus && typeof dispatchStatus === 'object') {
          if (dispatchStatus.inTransit) {
            notifications.push({
              id: `validation-${dispatchId}`,
              type: 'warning',
              title: 'GPS Validation Required',
              message: `Dispatch ${dispatchId} needs GPS confirmation for delivery.`,
              timestamp: (dispatch as any).createdAt ? (dispatch as any).createdAt * 1000 : Date.now(),
              read: false,
              dispatchId
            });
          }

          if (dispatchStatus.delivered) {
            notifications.push({
              id: `delivered-${dispatchId}`,
              type: 'success',
              title: 'Dispatch Delivered',
              message: `Dispatch ${dispatchId} has been successfully delivered.`,
              timestamp: Date.now() - Math.random() * 3600000,
              read: false,
              dispatchId
            });
          }

          if (dispatchStatus.failed) {
            notifications.push({
              id: `failed-${dispatchId}`,
              type: 'error',
              title: 'Dispatch Failed',
              message: `Dispatch ${dispatchId} failed. Payment has been refunded.`,
              timestamp: Date.now() - Math.random() * 3600000,
              read: false,
              dispatchId
            });
          }
        }
      } catch (error) {
        console.log(`Could not fetch dispatch ${dispatchId}`);
      }
    }

    return notifications;
  };

  const getNotificationType = (message: string): 'success' | 'warning' | 'error' | 'info' => {
    const msgLower = message.toLowerCase();
    if (msgLower.includes('delivered') || msgLower.includes('success')) return 'success';
    if (msgLower.includes('validation') || msgLower.includes('required')) return 'warning';
    if (msgLower.includes('failed') || msgLower.includes('cancelled')) return 'error';
    return 'info';
  };

  const getNotificationTitle = (message: string): string => {
    const msgLower = message.toLowerCase();
    if (msgLower.includes('dispatch created')) return 'New Dispatch Created';
    if (msgLower.includes('payment locked')) return 'Payment Secured';
    if (msgLower.includes('delivered')) return 'Dispatch Delivered';
    if (msgLower.includes('validation')) return 'Validation Required';
    if (msgLower.includes('failed')) return 'Dispatch Failed';
    return 'System Notification';
  };

  // Real-time updates
  useEffect(() => {
    if (wallet) {
      fetchNotifications();

      // Set up polling for real-time updates
      const interval = setInterval(() => {
        fetchNotifications();
      }, 15000); // Poll every 15 seconds

      return () => clearInterval(interval);
    }
  }, [wallet]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-yellow-400" />;
      case 'error': return <AlertTriangle className="w-4 h-4 text-red-400" />;
      default: return <Info className="w-4 h-4 text-blue-400" />;
    }
  };

  const markAsRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const formatTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    return `${minutes}m ago`;
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
      >
        <Bell className="w-5 h-5 text-gray-300" />
        {unreadCount > 0 && (
          <Badge className="absolute -top-1 -right-1 bg-red-500 text-white border-0 text-xs min-w-[20px] h-5 flex items-center justify-center p-0">
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -10 }}
              className="absolute right-0 top-12 w-80 z-50"
            >
              <Card className="glass-card border-white/10 shadow-2xl">
                <CardContent className="p-0">
                  <div className="flex items-center justify-between p-4 border-b border-white/10">
                    <h3 className="text-lg font-semibold text-white">Notifications</h3>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={markAllAsRead}
                          className="text-xs text-gray-400 hover:text-white"
                        >
                          Mark all read
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsOpen(false)}
                        className="text-gray-400 hover:text-white p-1"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="max-h-96 overflow-y-auto">
                    {loading ? (
                      <div className="p-8 text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-solana-green mx-auto"></div>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-8 text-center text-gray-400">
                        <Bell className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <p>No notifications</p>
                      </div>
                    ) : (
                      notifications.map((notification) => (
                        <motion.div
                          key={notification.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className={`relative p-4 border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer ${!notification.read ? 'bg-white/3' : ''
                            }`}
                          onClick={() => markAsRead(notification.id)}
                        >
                          <div className="flex gap-3">
                            <div className="flex-shrink-0 mt-0.5">
                              {getIcon(notification.type)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className={`text-sm font-medium ${notification.read ? 'text-gray-300' : 'text-white'
                                  }`}>
                                  {notification.title}
                                  {notification.dispatchId && (
                                    <span className="text-xs text-solana-green ml-2">
                                      #{notification.dispatchId}
                                    </span>
                                  )}
                                </h4>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeNotification(notification.id);
                                  }}
                                  className="text-gray-500 hover:text-gray-300 transition-colors"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <p className={`text-xs mt-1 ${notification.read ? 'text-gray-500' : 'text-gray-400'
                                }`}>
                                {notification.message}
                              </p>
                              <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
                                <Clock className="w-3 h-3" />
                                {formatTime(notification.timestamp)}
                              </div>
                            </div>
                          </div>
                          {!notification.read && (
                            <div className="absolute left-2 top-1/2 transform -translate-y-1/2 w-2 h-2 bg-solana-purple rounded-full" />
                          )}
                        </motion.div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NotificationBell;