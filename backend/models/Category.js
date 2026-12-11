import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 50 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, maxlength: 300, default: '' },
    icon: { type: String, default: 'Sparkles' }, // lucide-react icon name
  },
  { timestamps: true }
);

export default mongoose.model('Category', categorySchema);
