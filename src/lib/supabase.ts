import 'react-native-url-polyfill/auto';
import { secureStorage } from './secureStorage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

// Placeholder values keep the app from crashing before .env is filled in;
// the login screen warns when the project is not configured yet.
export const supabase = createClient(
  url ?? 'https://example.supabase.co',
  anonKey ?? 'public-anon-key',
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

export type PressureReading = {
  id: string;
  user_id: string;
  systolic: number;
  diastolic: number;
  pulse: number | null;
  measured_at: string;
  note: string | null;
};

export type Medication = {
  id: string;
  user_id: string;
  name: string;
  dose: string | null;
  times: string[]; // "HH:MM"
  active: boolean;
  created_at: string;
  instructions: string | null;
  stock: number | null;
  pills_per_dose: number;
};

export type MedicationLog = {
  id: string;
  user_id: string;
  medication_id: string;
  scheduled_time: string;
  taken_on: string; // YYYY-MM-DD
  taken_at: string;
};

export type Appointment = {
  id: string;
  user_id: string;
  kind: 'consulta' | 'exame';
  title: string;
  scheduled_at: string;
  location: string | null;
  notes: string | null;
  done: boolean;
  created_at: string;
  source: 'patient' | 'clinic';
  external_id: string | null;
  /** Google Meet link of an online clinic appointment. */
  meet_url?: string | null;
  /** The patient's answer to a clinic appointment. */
  attendance?: 'confirmed' | 'cancel_requested' | null;
  attendance_at?: string | null;
};

export type HealthLog = {
  id: string;
  user_id: string;
  logged_on: string; // YYYY-MM-DD
  weight_kg: number | null;
  symptoms: string[];
  swelling: boolean;
  note: string | null;
  created_at: string;
};

export type ClinicNotice = {
  id: string;
  title: string;
  body: string;
  expires_on: string | null;
  created_at: string;
};

export type CarePlan = {
  patient_id: string;
  target_systolic: number | null;
  target_diastolic: number | null;
  target_weight_kg: number | null;
  measure_freq: string | null;
  instructions: string | null;
  updated_at: string;
};

export type ClinicDocument = {
  id: string;
  patient_id: string;
  kind: 'receita' | 'exame' | 'atestado' | 'outro';
  title: string;
  file_path: string;
  created_at: string;
};

export type PatientRequest = {
  id: string;
  patient_id: string;
  patient_name: string | null;
  patient_phone: string | null;
  kind: 'retorno' | 'receita' | 'exame' | 'outro';
  message: string | null;
  status: 'aberto' | 'em_andamento' | 'concluido';
  reply: string | null;
  created_at: string;
  updated_at: string;
};
