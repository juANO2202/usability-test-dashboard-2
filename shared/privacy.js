// Detección de datos personales compartida por el servidor (validación y anonimización para la IA).
export const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
export const hasEmail = (text) => EMAIL.test(String(text ?? ''));
export const maskEmails = (text) => String(text ?? '').replace(new RegExp(EMAIL.source, 'g'), '[correo]');
