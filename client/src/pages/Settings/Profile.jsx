import React, { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { api } from '@/lib/axios';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
import { loginSuccess } from '@/redux/slice/authSlice';
import { isDirty, profileValues, toPayload, validate } from '@/lib/profileForm';

const PencilIcon = () => (
    <svg aria-hidden='true' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round' className='w-[5vw] md:w-[1.1vw] h-[5vw] md:h-[1.1vw] shrink-0'>
        <path d='M12 20h9' />
        <path d='M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z' />
    </svg>
);

const Spinner = () => (
    <span aria-hidden='true' className='w-[4.5vw] md:w-[1vw] h-[4.5vw] md:h-[1vw] border-2 border-current border-t-transparent rounded-full animate-spin' />
);

// Shared pill input look. Locked fields are grey; fields being edited get a black border.
const inputClass = (editing, hasError) =>
    `w-full p-[3vw] md:p-[.75vw] text-regularTextPhone md:text-regularText rounded-[15vw] md:rounded-[3.75vw] placeholder-[rgba(80,80,80,1)] border-[1px] transition-colors
     focus:outline-none focus:ring-2 focus:ring-black/30
     ${hasError ? 'border-red-500' : editing ? 'border-black bg-white' : 'border-gray-300 bg-gray-50 text-gray-600'}`;

export default function Profile({ user, onDirtyChange }) {
    const dispatch = useDispatch();

    // `saved` is what the server holds; `values` is what is on screen
    const [saved, setSaved] = useState(() => profileValues(user));
    const [values, setValues] = useState(saved);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [justSaved, setJustSaved] = useState(false);
    const [touched, setTouched] = useState(false);
    const firstFieldRef = useRef(null);

    const dirty = useMemo(() => editing && isDirty(saved, values), [editing, saved, values]);
    const errors = useMemo(() => validate(values), [values]);
    const hasErrors = Object.keys(errors).length > 0;
    const canSave = editing && dirty && !hasErrors && !saving;

    // Lets the settings page ask before switching tabs, and the browser before closing the page
    useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    // The success message fades on its own
    useEffect(() => {
        if (!justSaved) return undefined;
        const timer = setTimeout(() => setJustSaved(false), 4000);
        return () => clearTimeout(timer);
    }, [justSaved]);

    const startEditing = () => {
        setEditing(true);
        setJustSaved(false);
        setError('');
        setTouched(false);
        setTimeout(() => firstFieldRef.current?.focus(), 0);
    };

    const cancelEditing = () => {
        setValues(saved);
        setEditing(false);
        setError('');
        setTouched(false);
    };

    const change = (field) => (e) => {
        setValues((prev) => ({ ...prev, [field]: e.target.value }));
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setTouched(true);
        if (!canSave) return;

        setSaving(true);
        setError('');
        try {
            const response = await api.post(`/api/user/update/${user._id}`, toPayload(user._id, values));
            if (response.data.success) {
                const updated = response.data.message;
                dispatch(loginSuccess({ user: updated }));
                const next = profileValues(updated);
                setSaved(next);
                setValues(next);
                setEditing(false);
                setJustSaved(true);
                toast.success('Profile updated');
            } else {
                throw new Error('Failed to update profile.');
            }
        } catch (err) {
            // the form stays open with the edits intact, so nothing typed is lost
            const message = err.response?.data?.message || err.message || 'Failed to update profile. Please try again.';
            setError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    const fieldError = (field) => (touched || values[field] !== saved[field]) && errors[field];
    const labelClass = 'text-h6TextPhone md:text-h6Text font-bold mb-[5vw] md:mb-[1.25vw]';

    return (
        <form onSubmit={handleSubmit} noValidate className='flex flex-col gap-[6vw] md:gap-[1.5vw]'>
            <div className='flex flex-row flex-wrap gap-[3vw] md:gap-[1vw] items-center justify-between'>
                <div className='flex flex-row items-center gap-[3vw] md:gap-[1vw]'>
                    <h6 className='text-h6TextPhone md:text-h6Text font-bold'>Personal Information</h6>
                    {editing && (
                        <span className='px-[3vw] md:px-[.75vw] py-[.8vw] md:py-[.2vw] rounded-full bg-amber-100 text-amber-800 text-smallTextPhone md:text-smallText font-medium'>
                            Editing
                        </span>
                    )}
                </div>
                {!editing && (
                    <button
                        type='button'
                        onClick={startEditing}
                        className='inline-flex items-center justify-center gap-[2vw] md:gap-[.5vw] px-[5vw] md:px-[1.25vw] h-[11vw] md:h-[2.75vw] rounded-[14vw] md:rounded-[3.5vw] bg-black text-white text-regularTextPhone md:text-regularText font-medium shadow-[0px_2px_6px_rgba(0,_0,_0,_0.3)] transition hover:bg-gray-800 hover:shadow-[0px_4px_10px_rgba(0,_0,_0,_0.35)] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black'
                    >
                        <PencilIcon /> Edit Profile
                    </button>
                )}
            </div>

            {justSaved && (
                <p role='status' className='rounded-[3vw] md:rounded-[.75vw] bg-green-50 border border-green-200 text-green-800 px-[4vw] md:px-[1vw] py-[2.5vw] md:py-[.6vw] text-regularTextPhone md:text-regularText'>
                    Your profile has been updated.
                </p>
            )}
            {error && (
                <p role='alert' className='rounded-[3vw] md:rounded-[.75vw] bg-red-50 border border-red-200 text-red-700 px-[4vw] md:px-[1vw] py-[2.5vw] md:py-[.6vw] text-regularTextPhone md:text-regularText'>
                    {error}
                </p>
            )}

            <fieldset disabled={saving} className='contents'>
                <div>
                    <h6 className={labelClass}>Name</h6>
                    <div className='flex flex-col md:flex-row gap-[3vw] md:gap-[1.25vw]'>
                        <div className='w-full md:w-[18.875vw]'>
                            <input
                                ref={firstFieldRef}
                                id='firstName'
                                aria-label='First name'
                                aria-invalid={Boolean(fieldError('firstName'))}
                                readOnly={!editing}
                                value={values.firstName}
                                onChange={change('firstName')}
                                type='text'
                                className={inputClass(editing, fieldError('firstName'))}
                                placeholder='Name'
                            />
                            {fieldError('firstName') && <p className='mt-[1.5vw] md:mt-[.3vw] px-[3vw] md:px-[.75vw] text-smallTextPhone md:text-smallText text-red-600'>{errors.firstName}</p>}
                        </div>
                        <input
                            id='lastName'
                            aria-label='Surname'
                            readOnly={!editing}
                            value={values.lastName}
                            onChange={change('lastName')}
                            type='text'
                            className={`${inputClass(editing, false)} md:w-[18.875vw]`}
                            placeholder='Surname'
                        />
                    </div>
                </div>

                <div>
                    <h6 className={labelClass}>Your Gender</h6>
                    <div role='radiogroup' aria-label='Gender' className='flex flex-row gap-[6vw] md:gap-[1.5vw] px-[4vw] md:px-[1vw]'>
                        {['Male', 'Female'].map((option) => (
                            <label key={option} className={`py-[4vw] md:py-[1vw] flex flex-row text-regularTextPhone md:text-regularText ${editing ? 'cursor-pointer' : 'cursor-default text-gray-500'}`}>
                                <input
                                    type='radio'
                                    name='gender'
                                    value={option}
                                    checked={values.gender === option}
                                    onChange={change('gender')}
                                    disabled={!editing}
                                    className='accent-black w-[4.5vw] md:w-[1.125vw] h-[4.5vw] md:h-[1.125vw] my-auto mr-[3vw] md:mr-[.75vw]'
                                />
                                {option}
                            </label>
                        ))}
                    </div>
                </div>

                <div>
                    <h6 className={labelClass}>Email</h6>
                    <input
                        id='email'
                        aria-label='Email'
                        readOnly
                        type='email'
                        value={user.email || ''}
                        className={`${inputClass(false, false)} md:w-[28.25vw]`}
                    />
                    {editing && <p className='mt-[1.5vw] md:mt-[.3vw] px-[3vw] md:px-[.75vw] text-smallTextPhone md:text-smallText text-gray-500'>Your email address cannot be changed here.</p>}
                </div>

                <div>
                    <h6 className={labelClass}>Contact Number</h6>
                    <input
                        id='number'
                        aria-label='Contact number'
                        aria-invalid={Boolean(fieldError('number'))}
                        readOnly={!editing}
                        inputMode='numeric'
                        maxLength={10}
                        type='tel'
                        value={values.number}
                        onChange={(e) => setValues((prev) => ({ ...prev, number: e.target.value.replace(/\D/g, '') }))}
                        placeholder='Enter Number'
                        className={`${inputClass(editing, fieldError('number'))} md:w-[17.3125vw]`}
                    />
                    {fieldError('number') && <p className='mt-[1.5vw] md:mt-[.3vw] px-[3vw] md:px-[.75vw] text-smallTextPhone md:text-smallText text-red-600'>{errors.number}</p>}
                </div>
            </fieldset>

            {editing && (
                <div className='flex flex-col-reverse md:flex-row md:justify-end gap-[3vw] md:gap-[1vw]'>
                    <button
                        type='button'
                        onClick={cancelEditing}
                        disabled={saving}
                        className='h-[14vw] md:h-[3.5vw] md:w-[10vw] px-[3.5vw] md:px-[.875vw] text-regularTextPhone md:text-regularText rounded-[14vw] md:rounded-[3.5vw] border border-gray-400 bg-white text-gray-700 transition hover:bg-gray-100 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-black'
                    >
                        Cancel
                    </button>
                    <button
                        type='submit'
                        disabled={!canSave}
                        title={!dirty ? 'Change something to save' : undefined}
                        className='inline-flex items-center justify-center gap-[2vw] md:gap-[.5vw] h-[14vw] md:h-[3.5vw] md:w-[13.125vw] px-[3.5vw] md:px-[.875vw] text-regularTextPhone md:text-regularText rounded-[14vw] md:rounded-[3.5vw] bg-black text-white font-medium shadow-[0px_4px_10px_rgba(0,_0,_0,_0.4)] transition hover:bg-gray-800 active:scale-95 disabled:bg-gray-300 disabled:text-gray-500 disabled:shadow-none disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black'
                    >
                        {saving ? <><Spinner /> Saving…</> : 'Save Changes'}
                    </button>
                </div>
            )}
        </form>
    );
}

Profile.propTypes = {
    user: PropTypes.object.isRequired,
    onDirtyChange: PropTypes.func,
};
