import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();

export const deleteOldRides = functions.pubsub
    .schedule('every 24 hours')
    .onRun(async (context) => {
        const db = admin.firestore();
        const now = new Date();

        try {
            const ridesRef = db.collection('rides');
            const snapshot = await ridesRef
                .where('dateTime', '<', now)
                .get();

            const batch = db.batch();
            snapshot.docs.forEach(doc => {
                batch.delete(doc.ref);
            });

            await batch.commit();
            console.log(`Successfully deleted ${snapshot.size} old rides`);

        } catch (error) {
            console.error('Error deleting old rides:', error);
            throw error;
        }
    });

// Firestore-triggered function to send FCM notification on new notification document
export const sendNotificationOnCreate = functions.firestore
    .document('notifications/{notificationId}')
    .onCreate(async (snap, context) => {
        const notification = snap.data();
        const userId = notification.userId;
        const message = notification.message;
        const type = notification.type;
        const relatedRideId = notification.relatedRideId || null;

        if (!userId || !message) {
            console.log('Missing userId or message in notification document.');
            return;
        }

        // Fetch the user's FCM token from the users collection
        const userDoc = await admin.firestore().collection('users').doc(userId).get();
        const userData = userDoc.data();
        const fcmToken = userData && userData.fcmToken;

        if (!fcmToken) {
            console.log(`No FCM token found for user: ${userId}`);
            return;
        }

        // Prepare the notification payload
        const payload = {
            notification: {
                title: 'CabShare',
                body: message,
            },
            data: {
                type: type || 'OTHER',
                relatedRideId: relatedRideId || '',
            },
        };

        try {
            await admin.messaging().sendToDevice(fcmToken, payload);
            console.log(`Notification sent to user: ${userId}`);
        } catch (error) {
            console.error('Error sending FCM notification:', error);
        }
    });