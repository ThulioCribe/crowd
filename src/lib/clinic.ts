// Doctor shown in the app. CFM rules ask for CRM (and RQE when the specialty
// is named) wherever the doctor is identified.
export const clinic = {
  doctorName: 'Dr. Thiago Coelho Ribeiro',
  crm: 'CRM 52606/MG',
  rqe: '' as string, // fill in before naming the specialty in the app
};

export const doctorLine = [clinic.doctorName, clinic.crm, clinic.rqe && `RQE ${clinic.rqe}`]
  .filter(Boolean)
  .join(' · ');
