import React, { useState, useEffect, useRef } from "react"
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, format, addMonths, subMonths, isSameMonth, isSameDay, isToday, parseISO, isValid } from "date-fns"
import { tr } from "date-fns/locale"
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react"
import { clsx } from "clsx"
import { createPortal } from "react-dom"

export interface DatePickerProps {
  value: string | undefined // YYYY-MM-DD
  onChange: (date: string) => void
  label?: string
  placeholder?: string
  className?: string
  error?: boolean
  disabled?: boolean
  id?: string
  required?: boolean
}

export default function DatePicker({ value, onChange, label, placeholder = "Tarih seçin...", className, error, disabled, id, required }: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({})
  
  const parsedValue = value ? parseISO(value) : null
  const fallbackDate = value && (!parsedValue || !isValid(parsedValue)) ? new Date(value) : parsedValue
  const selectedDate = fallbackDate && isValid(fallbackDate) ? fallbackDate : null
  const [currentMonth, setCurrentMonth] = useState(selectedDate || new Date())
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (value) {
      const d = new Date(value)
      if (!isNaN(d.getTime())) {
        setCurrentMonth(d)
      }
    } else {
      setCurrentMonth(new Date())
    }
  }, [value])

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(monthStart)
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 })
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 })

  const dateFormat = "yyyy-MM-dd"
  const days = eachDayOfInterval({ start: startDate, end: endDate })
  
  const weekDays = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"]

  const nextMonth = (e: React.MouseEvent) => {
    e.stopPropagation()
    setCurrentMonth(addMonths(currentMonth, 1))
  }
  
  const prevMonth = (e: React.MouseEvent) => {
    e.stopPropagation()
    setCurrentMonth(subMonths(currentMonth, 1))
  }

  const onDateClick = (day: Date, e: React.MouseEvent) => {
    e.stopPropagation()
    onChange(format(day, dateFormat))
    setIsOpen(false)
  }

  // Close when clicking outside and handle positioning
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        // Check if click is inside the portal popup using the ref
        if (popupRef.current && popupRef.current.contains(event.target as Node)) return;
        
        setIsOpen(false)
      }
    }
    
    function updatePosition() {
        if (isOpen && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect()
            
            // Check if there's enough space below, otherwise render above (fixed viewport coordinates)
            const spaceBelow = window.innerHeight - rect.bottom
            const popupHeight = 350
            const popupWidth = 288
            
            const top = spaceBelow < popupHeight && rect.top > popupHeight
                ? Math.max(8, rect.top - popupHeight - 8)
                : Math.min(window.innerHeight - popupHeight - 8, rect.bottom + 8);
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - popupWidth - 8));
                
            setPopupStyle({
                top: `${top}px`,
                left: `${left}px`,
                width: `${popupWidth}px`
            })
        }
    }

    if (isOpen) {
        document.addEventListener("mousedown", handleClickOutside)
        window.addEventListener("scroll", updatePosition, true)
        window.addEventListener("resize", updatePosition)
        updatePosition()
    }

    return () => {
        document.removeEventListener("mousedown", handleClickOutside)
        window.removeEventListener("scroll", updatePosition, true)
        window.removeEventListener("resize", updatePosition)
    }
  }, [isOpen])

  return (
    <div className="relative flex flex-col w-full" ref={containerRef}>
      {label && (
        <label htmlFor={id} title={label} className={clsx('block text-xs font-semibold leading-5 min-h-[20px] mb-1.5', error ? 'text-rose-600' : 'text-slate-700')}>
          {label}
          {required && !label.trim().endsWith('*') && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
      )}
      {/* Hidden native input for required validation form submission (pointer-events-none so clicks never get intercepted) */}
      <input 
        type="text" 
        id={id} 
        value={value || ''} 
        readOnly 
        required={required} 
        className="sr-only pointer-events-none" 
        tabIndex={-1}
        aria-hidden="true"
      />

      <div 
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(!isOpen);
          }
        }}
        className={clsx(
          'flex items-center w-full h-[42px] rounded-xl border px-3.5 text-sm font-medium outline-none focus:outline-none transition-all duration-200 select-none',
          disabled ? 'bg-slate-50 text-slate-400 cursor-not-allowed border-slate-200' : 'bg-white cursor-pointer',
          error
              ? 'border-rose-300 text-rose-900 hover:border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
              : !disabled && 'border-slate-200 text-slate-800 hover:border-slate-300 focus:border-primary focus:ring-4 focus:ring-primary/10',
          isOpen && !error && !disabled ? 'border-primary ring-4 ring-primary/10' : '',
          className
        )}
      >
        <CalendarIcon className={clsx("w-4 h-4 mr-2 shrink-0", disabled ? "text-slate-300" : (error ? "text-rose-400" : "text-slate-400"))} />
        <span className={clsx("flex-1 truncate tabular-nums", !selectedDate && "text-slate-400 font-normal")}>
          {selectedDate ? format(selectedDate, "dd.MM.yyyy", { locale: tr }) : placeholder}
        </span>
      </div>

      {mounted && isOpen && createPortal(
        <div
            ref={popupRef}
            data-ignore-outside-clicks="true"
            style={popupStyle}
            className="fixed z-[99999] p-4 rounded-xl bg-white border border-slate-200 shadow-xl animate-in fade-in zoom-in-95 duration-150"
        >
            <div className="flex justify-between items-center mb-4">
                <button 
                  type="button"
                  onClick={prevMonth}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="font-bold text-slate-800 text-sm capitalize">
                  {format(currentMonth, "MMMM yyyy", { locale: tr })}
                </div>
                <button 
                  type="button"
                  onClick={nextMonth}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-2">
                {weekDays.map((day) => (
                  <div key={day} className="text-center text-[10px] font-bold text-slate-400">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {days.map((day, i) => {
                  const isSelected = selectedDate ? isSameDay(day, selectedDate) : false
                  const isCurrentMonth = isSameMonth(day, monthStart)
                  const isDayToday = isToday(day)

                  let btnClass = "w-8 h-8 mx-auto rounded-lg flex items-center justify-center text-sm transition-all duration-200 "
                  
                  if (isSelected) {
                    btnClass += "bg-primary text-white font-bold shadow-md shadow-primary/30"
                  } else if (isDayToday) {
                    btnClass += "bg-primary/10 text-primary font-bold hover:bg-primary/15"
                  } else if (isCurrentMonth) {
                    btnClass += "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  } else {
                    btnClass += "text-slate-400 hover:bg-slate-50"
                  }

                  return (
                    <button
                      key={day.toString()}
                      type="button"
                      onClick={(e) => onDateClick(day, e)}
                      className={btnClass}
                    >
                      {format(day, "d")}
                    </button>
                  )
                })}
              </div>
        </div>,
        document.body
      )}
    </div>
  )
}
