//src/components/admin/DashboardStats.tsx
import React from 'react';
import { motion } from 'framer-motion';
import { Truck, AlertTriangle, CheckCircle, TrendingUp, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface StatsData {
  total: number;
  pending: number;
  inTransit: number;
  delivered: number;
  totalRevenue: number;
  avgWeight: number;
}

interface DashboardStatsProps {
  stats: StatsData;
}

const DashboardStats: React.FC<DashboardStatsProps> = ({ stats }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
    >
      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">Total</CardTitle>
          <Truck className="w-4 h-4 text-solana-purple" />
        </CardHeader>
        <CardContent>
          <div className="text-xl font-bold text-white">{stats.total}</div>
        </CardContent>
      </Card>

      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">Pending</CardTitle>
          <AlertTriangle className="w-4 h-4 text-yellow-400" />
        </CardHeader>
        <CardContent>
          <div className="text-xl font-bold text-white">{stats.pending}</div>
        </CardContent>
      </Card>

      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">In Transit</CardTitle>
          <Truck className="w-4 h-4 text-web3-blue" />
        </CardHeader>
        <CardContent>
          <div className="text-xl font-bold text-white">{stats.inTransit}</div>
        </CardContent>
      </Card>

      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">Delivered</CardTitle>
          <CheckCircle className="w-4 h-4 text-solana-green" />
        </CardHeader>
        <CardContent>
          <div className="text-xl font-bold text-white">{stats.delivered}</div>
        </CardContent>
      </Card>

      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">Revenue</CardTitle>
          <TrendingUp className="w-4 h-4 text-solana-green" />
        </CardHeader>
        <CardContent>
          <div className="text-lg font-bold text-white">{(stats.totalRevenue).toFixed(0)} sol</div>
        </CardContent>
      </Card>

      <Card className="glass-card border-white/10">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-xs font-medium text-gray-400">Avg Weight</CardTitle>
          <Users className="w-4 h-4 text-web3-cyan" />
        </CardHeader>
        <CardContent>
          <div className="text-lg font-bold text-white">{stats.avgWeight.toFixed(1)}t</div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default DashboardStats;
