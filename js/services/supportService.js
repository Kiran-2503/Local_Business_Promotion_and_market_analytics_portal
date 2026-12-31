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

  if (error) {
    return { error };
  }

  try {
    const { error: fnError } = await supabase.functions.invoke('send-support-notification', {
      body: payload,
    });
    if (fnError) {
      console.error('Support notification email failed:', fnError);
    }
  } catch (notifyErr) {
    console.error('Support notification invocation error:', notifyErr);
  }

  return { error: null };
}
