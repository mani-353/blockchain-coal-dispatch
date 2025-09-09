//src/components/AdminAuth.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, MapPin, Phone, Mail, Building, Lock, CheckCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useToast } from '../hooks/use-toast';
import { useWallet, useAnchorWallet, useConnection } from '@solana/wallet-adapter-react';
import { Program, AnchorProvider, web3, utils, BN } from '@project-serum/anchor';
import idl from '../idl.json';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '@/firebaseConfig';
import { GeoPoint } from 'firebase/firestore';


interface CompanyLocation {
  lat: number;
  lng: number;
  address?: string; // optional, not stored in Firestore
}
const { SystemProgram } = web3;
const programID = new web3.PublicKey('HaeQAxYv9gPUWNEA77LGbCSGdwoxnqnprBxnd5PKWQnX');
const getProgram = (wallet: any, connection: any) => {
  const provider = new AnchorProvider(connection, wallet, {});
  return new Program(idl as any, programID, provider);
};

const getCompanyPda = async (authority: web3.PublicKey) => {
  const [pda] = await web3.PublicKey.findProgramAddress(
    [Buffer.from("profile"), authority.toBuffer()],
    programID
  );
  return pda;
};
const AdminAuth: React.FC = () => {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const { publicKey, sendTransaction } = useWallet();
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const { login, signup, sendOTP, verifyOTP, pendingVerification } = useAuth();
  const { toast } = useToast();
  useEffect(() => {
    if (publicKey) {
      setSignupData(prev => ({
        ...prev,
        companyWallet: publicKey.toBase58()
      }));
    }
  }, [publicKey]);
  // Login form state
  const [loginData, setLoginData] = useState({
    email: '',
    password: ''
  });

  // Signup form state
  const [signupData, setSignupData] = useState({
    companyName: '',
    location: { lat: 0, lng: 0, address: '' } as CompanyLocation,
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    companyWallet: ''
  });


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const success = await login(loginData.email, loginData.password);
    if (success) {
      toast({
        title: "Login Successful",
        description: "Welcome to your admin dashboard",
      });
      navigate('/admin/dashboard'); // <-- Redirect here
    } else {
      toast({
        title: "Login Failed",
        description: "Invalid credentials",
        variant: "destructive",
      });
    }
  };


  const handleSignup = async (e: React.FormEvent) => {
    if (!publicKey) {
      toast({
        title: "Wallet Not Connected",
        description: "Please connect your wallet to complete registration.",
        variant: "destructive",
      });
      return;
    }

    e.preventDefault();

    if (signupData.password !== signupData.confirmPassword) {
      toast({
        title: "Password Mismatch",
        description: "Passwords do not match",
        variant: "destructive",
      });
      return;
    }

    const success = await signup(signupData);
    if (success) {
      localStorage.setItem("signupData", JSON.stringify(signupData)); // Save to localStorage
      await sendOTP(signupData.phone);
      toast({
        title: "Signup Successful",
        description: "OTP sent to your phone",
      });
    }


  };

  const handleOTPVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicKey) {
      toast({
        title: "Wallet Not Connected",
        description: "Please connect your wallet to complete registration.",
        variant: "destructive",
      });
      return;
    }
    try {
      await window.confirmationResult.confirm(otp);
      toast({
        title: "OTP Verified",
        description: "Phone verification successful!",
      });

      // Save user in Firebase
      const storedData = JSON.parse(localStorage.getItem("signupData") || "{}");

      if (!storedData.email || !storedData.companyName) {
        toast({
          title: "Signup Data Missing",
          description: "Please restart signup.",
          variant: "destructive"
        });
        return;
      }

      const geoLocation = new GeoPoint(
        storedData.location.lat,
        storedData.location.lng
      );

      const companyRef = doc(db, 'companies', storedData.email);
      const companyData = {
        companyName: storedData.companyName,
        location: geoLocation,
        email: storedData.email,
        password: storedData.password,
        phone: storedData.phone,
        wallet: storedData.companyWallet,
      };

      await setDoc(companyRef, companyData);
      console.log("✅ Firebase company record created:", storedData.email);

      const program = getProgram(wallet, connection); // ✅ fixed!
      // << valid now, no hooks used
      const companyPda = await getCompanyPda(publicKey);
      console.log("✅ PDA derived:", companyPda.toBase58());

      const ix = await program.methods
        .initializeCompany()
        .accounts({
          profile: companyPda,
          authority: publicKey,
          systemProgram: SystemProgram.programId,
        })
        .instruction(); // 👈 generate raw instruction

      const recentBlockhash = await connection.getLatestBlockhash();

      const tx = new web3.Transaction({
        recentBlockhash: recentBlockhash.blockhash,
        feePayer: publicKey,
      }).add(ix);

      const signedTx = await sendTransaction(tx, connection);
      await connection.confirmTransaction(signedTx, 'confirmed');

      console.log("✅ Company initialized on-chain. TX:", signedTx);

      const success = await verifyOTP();
      if (!success) {
        toast({
          title: "Verification Failed",
          description: "Please try again.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Company Initialized",
        description: "Your account is ready!",
      });

      console.log("Trying to navigate to /admin/dashboard");
      // ✅ Guaranteed redirect
      setTimeout(() => {
        console.log("Navigating now...");
        navigate("/admin/dashboard");
      }, 200); // slight delay allows React state to settle

    } catch (err) {
      console.error(err);
      toast({
        title: "Verification Failed",
        description: "Invalid OTP or initialization failed",
        variant: "destructive",
      });
    }
  };



  if (pendingVerification) {
    return (
      <div className="min-h-screen bg-dark-gradient flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md"
        >
          <Card className="glass-card border-white/10">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl text-white flex items-center justify-center gap-2">
                <CheckCircle className="w-6 h-6 text-green-400" />
                Verify Your Phone
              </CardTitle>
              <p className="text-gray-400">Enter the OTP sent to your phone number</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleOTPVerification} className="space-y-4">
                <div>
                  <Label className="text-gray-300">Enter OTP</Label>
                  <Input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="bg-white/5 border-white/20 text-white"
                    maxLength={6}
                  />
                  <p className="text-xs text-gray-500 mt-1">Demo OTP: 123456</p>
                </div>
                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-solana-purple to-web3-violet"
                >
                  Verify OTP
                </Button>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-gradient flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="absolute top-4 right-4">
          {publicKey ? (
            <Button variant="outline" className="text-white border-green-500">
              Connected: {publicKey.toBase58().slice(0, 4)}...{publicKey.toBase58().slice(-4)}
            </Button>
          ) : (
            <Button
              onClick={() => {
                const el = document.querySelector("button[aria-label='Connect wallet']");
                if (el) (el as HTMLButtonElement).click();
              }}
              className="bg-solana-purple text-white"
            >
              Connect Wallet
            </Button>
          )}
        </div>

        <Card className="glass-card border-white/10">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl text-white">
              {isLogin ? 'Admin Login' : 'Admin Registration'}
            </CardTitle>
            <p className="text-gray-400">
              {isLogin ? 'Access your coal dispatch dashboard' : 'Create your admin account'}
            </p>
          </CardHeader>

          <CardContent>
            <AnimatePresence mode="wait">
              {isLogin ? (
                <motion.form
                  key="login"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  onSubmit={handleLogin}
                  className="space-y-4"
                >
                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Mail className="w-4 h-4" />
                      Email
                    </Label>
                    <Input
                      type="email"
                      value={loginData.email}
                      onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                      className="bg-white/5 border-white/20 text-white"
                      required
                    />
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      Password
                    </Label>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        value={loginData.password}
                        onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                        className="bg-white/5 border-white/20 text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-solana-purple to-web3-violet"
                  >
                    Login
                  </Button>
                </motion.form>
              ) : (
                <motion.form
                  key="signup"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  onSubmit={handleSignup}
                  className="space-y-4"
                >
                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Building className="w-4 h-4" />
                      Coal Mine Company Name
                    </Label>
                    <Input
                      type="text"
                      value={signupData.companyName}
                      onChange={(e) => setSignupData({ ...signupData, companyName: e.target.value })}
                      className="bg-white/5 border-white/20 text-white"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-gray-300">Latitude</Label>
                      <Input
                        type="number"
                        step="any"
                        value={signupData.location.lat}
                        onChange={(e) => setSignupData({
                          ...signupData,
                          location: { ...signupData.location, lat: parseFloat(e.target.value) }
                        })}
                        className="bg-white/5 border-white/20 text-white"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-gray-300">Longitude</Label>
                      <Input
                        type="number"
                        step="any"
                        value={signupData.location.lng}
                        onChange={(e) => setSignupData({
                          ...signupData,
                          location: { ...signupData.location, lng: parseFloat(e.target.value) }
                        })}
                        className="bg-white/5 border-white/20 text-white"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <MapPin className="w-4 h-4" />
                      Address
                    </Label>
                    <Input
                      type="text"
                      value={signupData.location.address}
                      onChange={(e) => setSignupData({
                        ...signupData,
                        location: { ...signupData.location, address: e.target.value }
                      })}
                      className="bg-white/5 border-white/20 text-white"
                      required
                    />
                    <p className="text-xs text-yellow-400 mt-1">
                      ⚠️ This location will be used during dispatch initialization. Please enter accurate GPS coordinates.
                    </p>
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Mail className="w-4 h-4" />
                      Email
                    </Label>
                    <Input
                      type="email"
                      value={signupData.email}
                      onChange={(e) => setSignupData({ ...signupData, email: e.target.value })}
                      className="bg-white/5 border-white/20 text-white"
                      required
                    />
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Phone className="w-4 h-4" />
                      Phone Number
                    </Label>
                    <Input
                      type="tel"
                      value={signupData.phone}
                      onChange={(e) => setSignupData({ ...signupData, phone: e.target.value })}
                      className="bg-white/5 border-white/20 text-white"
                      required
                    />
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      Password
                    </Label>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        value={signupData.password}
                        onChange={(e) => setSignupData({ ...signupData, password: e.target.value })}
                        className="bg-white/5 border-white/20 text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <Label className="text-gray-300 flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      Confirm Password
                    </Label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={signupData.confirmPassword}
                        onChange={(e) => setSignupData({ ...signupData, confirmPassword: e.target.value })}
                        className="bg-white/5 border-white/20 text-white pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-solana-purple to-web3-violet"
                  >
                    Create Account
                  </Button>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="mt-6 text-center">
              <button
                onClick={() => setIsLogin(!isLogin)}
                className="text-solana-purple hover:text-solana-green transition-colors"
              >
                {isLogin ? "Don't have an account? Sign up" : "Already have an account? Login"}
              </button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
};

export default AdminAuth;


