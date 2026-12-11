import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    nameLower: { type: String, required: true, unique: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    description: { type: String, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

skillSchema.pre('validate', function setLower() {
  if (this.name) this.nameLower = this.name.trim().toLowerCase();
});
skillSchema.index({ category: 1, isActive: 1 });

export default mongoose.model('Skill', skillSchema);
