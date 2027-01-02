import { useId } from 'react';
import PropTypes from 'prop-types';
import { STOCK_OPTIONS } from '@/lib/stockFilter';

// The "Stock Availability" group at the top of every listing page's filter panel.
export default function StockFilter({ value, onChange }) {
    const name = useId();
    return (
        <fieldset className='font-roboto border-b border-gray-200 pb-[3vw] md:pb-[1vw]'>
            <legend className='font-semibold text-gray-800 text-smallTextPhone md:text-mediumText py-[3vw] md:py-[.9vw]'>
                Stock Availability
            </legend>
            {STOCK_OPTIONS.map((option) => (
                <label key={option.value} className='flex flex-row gap-[1.5vw] md:gap-[.6vw] items-center cursor-pointer hover:bg-gray-50 transition-colors rounded-md px-[1vw] md:px-[.5vw] py-[1.25vw] md:py-[.4vw]'>
                    <input
                        type='radio'
                        name={name}
                        value={option.value}
                        checked={value === option.value}
                        onChange={() => onChange(option.value)}
                        className='accent-black w-[3.5vw] h-[3.5vw] md:w-[1vw] md:h-[1vw] cursor-pointer shrink-0'
                    />
                    <span className={`text-smallTextPhone md:text-regularText ${value === option.value ? 'text-black font-semibold' : 'text-gray-700'}`}>{option.label}</span>
                </label>
            ))}
        </fieldset>
    );
}

StockFilter.propTypes = {
    value: PropTypes.oneOf(STOCK_OPTIONS.map((option) => option.value)).isRequired,
    onChange: PropTypes.func.isRequired,
};
