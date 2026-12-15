/**
 * FormInput ve FormTextarea gibi sarıcı (wrapper) div + iç input/textarea yapısına sahip
 * merkezi bileşenlerde, dışarıdan yanlışlıkla `form-input`, `border`, `p-2.5`, `rounded-xl`, `bg-*`
 * gibi iç kutu stilleri `className` olarak geçilse dahi çift çerçeve (box-in-box) oluşmasını engeller.
 *
 * - Yerleşim sınıfları (w-*, flex-*, col-span-*, m*, self-*, animate-*) dış wrapper'da kalır.
 * - Tipografi / yükseklik / hizalama sınıfları (text-*, font-*, tracking-*, uppercase, h-*, min-h-*, resize-*) iç input'a aktarılır.
 * - Çift çerçeve oluşturan sınıflar (form-input, border*, p-*, px-*, py-*, rounded*, bg-*, shadow*, ring*, outline-*, focus:*) dış wrapper'dan temizlenir.
 */
export function splitFormClasses(className?: string): { wrapperClass: string; forwardedInputClass: string } {
    if (!className) return { wrapperClass: '', forwardedInputClass: '' };

    const tokens = className.trim().split(/\s+/).filter(Boolean);
    const wrapper: string[] = [];
    const forwarded: string[] = [];

    const WRAPPER_REGEX = /^(w-|min-w-|max-w-|flex($|-)|grow|shrink|basis-|col-span-|row-span-|m-|mx-|my-|mt-|mb-|ml-|mr-|self-|order-|hidden|block|inline|animate-|duration-|delay-|z-)/;
    const FORWARD_INPUT_REGEX = /^(text-|font-|tracking-|leading-|uppercase|lowercase|capitalize|placeholder|h-|min-h-|max-h-|resize-|pl-|pr-|cursor-)/;
    const STRIP_DOUBLE_BOX_REGEX = /^(form-input|form-textarea|form-select|border($|-)|p-|px-|py-|pt-|pb-|rounded($|-)|bg-|shadow($|-)|ring($|-)|outline($|-)|focus:|hover:border)/;

    for (const token of tokens) {
        if (STRIP_DOUBLE_BOX_REGEX.test(token)) {
            continue;
        }
        if (WRAPPER_REGEX.test(token)) {
            wrapper.push(token);
        } else if (FORWARD_INPUT_REGEX.test(token)) {
            forwarded.push(token);
        } else {
            wrapper.push(token);
        }
    }

    return {
        wrapperClass: wrapper.join(' '),
        forwardedInputClass: forwarded.join(' '),
    };
}
