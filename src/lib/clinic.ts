// Doctor shown in the app. CFM rules ask for CRM and RQE wherever the doctor
// and the specialty are named. Checked on the CFM portal on 2026-12-16.
export const clinic = {
  doctorName: 'Dr. Thiago Coelho Ribeiro',
  specialty: 'Cardiologista',
  crm: 'CRM 52606/MG',
  rqe: '70746', // Cardiologia
  /** Clinic WhatsApp with area code, digits only (e.g. '31999998888'). Empty hides the WhatsApp buttons. */
  whatsapp: '5571999001809',
  /** Clinic e-mail that receives the pressure report (also the contact on the public privacy page). Empty hides the button. */
  email: 'thuliocribe@hotmail.com',
};

export const doctorLine = `${clinic.doctorName} · ${clinic.specialty}`;
export const registryLine = `${clinic.crm} · RQE ${clinic.rqe}`;
