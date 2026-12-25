import mongoose from 'mongoose';

export const SYNC_STATUSES = ['Pending', 'Synced', 'Failed', 'Update Required', 'Deleted'];

// Sync tracking lives apart from Products so product data is never overwritten.
const merchantSyncSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Products', required: true, unique: true },
    offerId: { type: String, required: true },
    status: { type: String, enum: SYNC_STATUSES, default: 'Pending', index: true },
    listed: { type: Boolean, default: false }, // true while Merchant Center holds the offer
    excluded: { type: Boolean, default: false }, // removed by an admin; bulk sync must not re-add it
    registeredAt: Date, // first successful registration
    lastAttemptAt: Date,
    lastSuccessAt: Date,
    errorCode: String,
    errorMessage: String,
    warnings: [String],
    payloadHash: String,
    merchantProductName: String,
    googleStatus: mongoose.Schema.Types.Mixed, // approval state, filled by the status check
  },
  { timestamps: true }
);

const MerchantSync = mongoose.model('MerchantSync', merchantSyncSchema);

export default MerchantSync;
