import { supabase } from '../config/supabase.js';

export async function submitSupportMessage({ name, email, topic, message }) {
  const payload = {
    name: String(name || '').trim(),
    email: String(email || '').trim(),
    topic: String(topic || '').trim(),
    message: String(message || '').trim(),
  };

  if (!payload.name || !payload.email || !payload.topic || !payload.message) {
    return { error: new Error('All fields are required.') };
  }

  const { error } = await supabase
    .from('support_messages')
    .insert(payload);

  return { error: error || null };
}
