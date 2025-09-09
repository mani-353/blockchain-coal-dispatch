import { PublicKeyInitData } from "@solana/web3.js";

export interface Location {
  lat: number;
  lng: number;
  address: string;
}

export interface SensorEntry {
  lat: any;
  timestamp: number;
  weight: number;
  latitude: number;
  longitude: number;
}


export interface Dispatch {
  sender: PublicKeyInitData;
  receiverKey: string;
  isCurrentUserReceiver: boolean;
  isCurrentUserSender: boolean;
  loadValidated: any;
  isPaymentReleased: boolean;
  gpsConfirmed: any;
  id: string;
  publicKey: string;
  origin: Location;
  destination: Location;
  coalType: string;
  quantity: number;
  status: 'pending' | 'intransit' | 'delivered' | 'cancelled';
  driver: string;
  vehicleId: string;
  createdAt: number;
  estimatedDelivery: number;
  currentLocation?: Location;
  sensorData: SensorEntry[];
  price: number;
  customer: string;
}

export interface User {
  publicKey: string;
  role: 'admin' | 'user';
  name: string;
  email: string;
}

export interface AnomalyRecord {
  id: string;
  dispatchId: string;
  timestamp: number;
  weightDifference: number;
  previousWeight: number;
  currentWeight: number;
  emailSent: boolean;
  deviceId: string;
}