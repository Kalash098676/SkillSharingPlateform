import {
  Code2, Globe, Palette, Megaphone, MessagesSquare, Camera, Briefcase, Languages, Sparkles, Handshake,
  GraduationCap, Zap, Target, Trophy, Crown, Award, Music, BookOpen, Dumbbell, ChefHat, Heart, Calculator,
} from 'lucide-react';

export const ICONS = {
  Code2, Globe, Palette, Megaphone, MessagesSquare, Camera, Briefcase, Languages, Sparkles, Handshake,
  GraduationCap, Zap, Target, Trophy, Crown, Award, Music, BookOpen, Dumbbell, ChefHat, Heart, Calculator,
};

export const iconFor = (name) => ICONS[name] || Sparkles;
