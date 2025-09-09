// utils/anomalyService.ts
import { AnomalyRecord } from "@/types/dispatch";

class AnomalyService {
    private static instance: AnomalyService;
    private anomalyRecords: Map<string, AnomalyRecord> = new Map();
    private deviceId: string;
    private emailServerUrl: string;

    constructor() {
        // Generate unique device ID for this session
        this.deviceId = this.generateDeviceId();
        // Point to your Express server
        this.emailServerUrl = process.env.REACT_APP_EMAIL_SERVER_URL || 'http://localhost:5000';

        console.log('🔧 AnomalyService initialized');
        console.log('📱 Device ID:', this.deviceId);
        console.log('🌐 Email Server URL:', this.emailServerUrl);
    }

    static getInstance(): AnomalyService {
        if (!AnomalyService.instance) {
            AnomalyService.instance = new AnomalyService();
        }
        return AnomalyService.instance;
    }

    private generateDeviceId(): string {
        return `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateAnomalyId(dispatchId: string, timestamp: number): string {
        return `${dispatchId}_${Math.floor(timestamp / 300000)}`; // 5-minute window
    }

    async checkAndRecordAnomaly(
        dispatchId: string,
        currentWeight: number,
        previousWeight: number,
        dispatchStatus: string,
        senderEmail: string,
        receiverEmail: string,
        dispatchDetails: any
    ): Promise<boolean> {
        console.log('🔍 Checking for anomaly:');
        console.log(`   - Dispatch ID: ${dispatchId}`);
        console.log(`   - Current Weight: ${currentWeight}`);
        console.log(`   - Previous Weight: ${previousWeight}`);
        console.log(`   - Status: ${dispatchStatus}`);

        if (dispatchStatus !== 'intransit') {
            console.log('⏭️ Skipping anomaly check - dispatch not in transit');
            return false; // Don't process anomalies for non-intransit dispatches
        }

        const weightDifference = Math.abs(currentWeight - previousWeight);
        console.log(`⚖️ Weight difference: ${weightDifference} tons`);

        if (weightDifference > 5) {
            console.log('🚨 ANOMALY DETECTED! Weight difference exceeds 5 tons');

            const timestamp = Date.now();
            const anomalyId = this.generateAnomalyId(dispatchId, timestamp);

            // Check if anomaly already recorded in this time window
            if (this.anomalyRecords.has(anomalyId)) {
                console.log('⚠️ Anomaly already processed for this time window:', anomalyId);
                return false; // Anomaly already processed
            }

            // Record anomaly
            const anomalyRecord: AnomalyRecord = {
                id: anomalyId,
                dispatchId,
                timestamp,
                weightDifference,
                previousWeight,
                currentWeight,
                emailSent: false,
                deviceId: this.deviceId
            };

            this.anomalyRecords.set(anomalyId, anomalyRecord);
            console.log('📝 Anomaly recorded:', anomalyRecord);

            // Send email notification
            try {
                console.log('📧 Attempting to send anomaly notification...');
                await this.sendAnomalyNotification(
                    anomalyRecord,
                    senderEmail,
                    receiverEmail,
                    dispatchDetails
                );
                anomalyRecord.emailSent = true;
                console.log('✅ Anomaly notification sent successfully!');
                console.log(`📤 Emails sent to: ${senderEmail}, ${receiverEmail}`);
                return true;
            } catch (error) {
                console.error('❌ Failed to send anomaly email:', error);
                console.error('❌ Error details:', error instanceof Error ? error.message : 'Unknown error');
                return false;
            }
        } else {
            console.log('✅ No anomaly detected - weight difference within acceptable range');
        }

        return false;
    }

    private async sendAnomalyNotification(
        anomaly: AnomalyRecord,
        senderEmail: string,
        receiverEmail: string,
        dispatchDetails: any
    ): Promise<void> {
        const emailData = {
            anomalyId: anomaly.id,
            dispatchId: anomaly.dispatchId,
            currentWeight: anomaly.currentWeight,
            previousWeight: anomaly.previousWeight,
            weightDifference: anomaly.weightDifference,
            timestamp: anomaly.timestamp,
            senderEmail,
            receiverEmail,
            dispatchDetails: {
                origin: dispatchDetails.origin,
                destination: dispatchDetails.destination,
                coalType: dispatchDetails.coalType,
                quantity: dispatchDetails.quantity,
                status: dispatchDetails.status,
                driver: dispatchDetails.driver,
                vehicleId: dispatchDetails.vehicleId,
                price: dispatchDetails.price
            }
        };

        console.log('📦 Preparing email data:', JSON.stringify(emailData, null, 2));
        console.log('🌐 Sending request to:', `${this.emailServerUrl}/api/send-anomaly-email`);

        try {
            const response = await fetch(`${this.emailServerUrl}/api/send-anomaly-email`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(emailData)
            });

            console.log('📡 Email API response status:', response.status);
            console.log('📡 Email API response ok:', response.ok);

            if (!response.ok) {
                const errorText = await response.text();
                console.error('❌ Email API error response:', errorText);
                throw new Error(`Failed to send email notification: ${response.status} - ${errorText}`);
            }

            const result = await response.json();
            console.log('✅ Email API success response:', result);

        } catch (error) {
            console.error('❌ Network error sending email:', error);
            if (error instanceof TypeError && error.message.includes('fetch')) {
                console.error('🔗 Connection error - Is the email server running on port 5000?');
                console.error('💡 Make sure to run: node server.js');
            }
            throw error;
        }
    }

    getAnomalyHistory(dispatchId: string): AnomalyRecord[] {
        const history = Array.from(this.anomalyRecords.values())
            .filter(record => record.dispatchId === dispatchId)
            .sort((a, b) => b.timestamp - a.timestamp);

        console.log(`📊 Retrieved ${history.length} anomaly records for dispatch ${dispatchId}`);
        return history;
    }

    // Debug method to check service status
    getServiceStatus() {
        const status = {
            deviceId: this.deviceId,
            emailServerUrl: this.emailServerUrl,
            totalAnomalies: this.anomalyRecords.size,
            records: Array.from(this.anomalyRecords.entries())
        };
        console.log('🔍 AnomalyService Status:', status);
        return status;
    }
}

export default AnomalyService;