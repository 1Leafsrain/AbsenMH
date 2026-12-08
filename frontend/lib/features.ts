/**
 * Features that exist in the API but are hidden in the interface for now.
 * Face ID: the school decided on cards only for the time being. Face references, face terminals and their
 * consent records stay in the API and the database, so turning this on brings the screens back unchanged.
 */
export const FACE_ID = false;

/**
 * Teachers' own attendance (gate cards for teachers, the "Absensi Guru" page): not used, because the state keeps
 * teachers' attendance in its own system. The API and the data stay, so turning this on brings the screens back.
 */
export const TEACHER_ATTENDANCE = false;
