import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, supabaseConfigured } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  // رسالة بتظهر في صفحة الدخول لو الحساب مش موجود (اتمسح) بدل ما الصفحة تفضل مستنية
  const [authError, setAuthError] = useState(null)

  const loadProfile = useCallback(async (uid) => {
    if (!uid) {
      setProfile(null)
      return null
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    if (!data && !error) {
      // مفيش صف بروفايل للحساب ده — يعني الحساب اتمسح. نخرج برسالة واضحة
      // بدل ما نفضل واقفين على «جاري تجهيز الحساب…» للأبد
      setProfile(null)
      setAuthError('الحساب مش موجود أو متوقف، كلّم المشرف.')
      setTimeout(() => { supabase.auth.signOut() }, 0)
      return null
    }
    setProfile(data ?? null)
    return data ?? null
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false)
      return
    }
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      let s = data.session
      // لو التوكن منتهي أو الريفريش بايظ، نجرّب نجدد الجلسة، ولو فشل نرجّعه لصفحة الدخول
      const now = Math.floor(Date.now() / 1000)
      if (s && s.expires_at && s.expires_at <= now + 30) {
        const { data: r, error: rerr } = await supabase.auth.refreshSession()
        if (rerr || !r?.session) {
          try { await supabase.auth.signOut() } catch { /* ignore */ }
          setSession(null)
          setProfile(null)
          setAuthError('الجلسة انتهت، سجّل الدخول تاني.')
          setLoading(false)
          return
        }
        s = r.session
      }
      setSession(s)
      await loadProfile(s?.user?.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, s) => {
      setSession(s)
      await loadProfile(s?.user?.id)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = (email, password) => {
    setAuthError(null)
    return supabase.auth.signInWithPassword({ email, password })
  }

  const signUp = (fullName, email, password) =>
    supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })

  const signOut = () => supabase.auth.signOut()

  // تغيير كلمة مرور المستخدم الحالي
  const changePassword = (password) => supabase.auth.updateUser({ password })

  const reloadProfile = useCallback(() => loadProfile(session?.user?.id), [loadProfile, session])

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        authError,
        clearAuthError: () => setAuthError(null),
        signIn,
        signUp,
        signOut,
        changePassword,
        reloadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
