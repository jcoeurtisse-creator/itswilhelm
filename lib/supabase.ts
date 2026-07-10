import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://jkoiflcnnxotrvpoffpy.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imprb2lmbGNubnhvdHJ2cG9mZnB5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NTU2MDQsImV4cCI6MjA5NDIzMTYwNH0.IovdsMuTpWmj_diE40IIgc2K_v_Qo8_6ltYjpABJM9w'; 

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
