"use client";

import { useState, useTransition } from "react";
import { Mail, Loader } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/app/_components/ui/button";
import { resendVerificationEmail } from "@/app/actions/resend-verification";

interface ResendVerificationProps {
  email: string;
}

export default function ResendVerification({
  email,
}: ResendVerificationProps) {
  const [isPending, startTransition] = useTransition();
  const [sentRequest, setSentRequest] = useState(false);

  function handleResend() {
    if (!email.trim()) {
      toast.error("Email address is missing.");
      return;
    }

    startTransition(async () => {
      const result = await resendVerificationEmail({ email });

      if (result.success) {
        setSentRequest(true);
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
   <div className="mt-5">
  <Button
    type="button"
    variant="outline"
    className="w-full border-[#FE2C55] bg-[#FE2C55] text-white hover:border-[#25F4EE] hover:bg-[#25F4EE] hover:text-black transition-all duration-300"
    disabled={isPending || sentRequest || !email.trim()}
    onClick={handleResend}
  >
    {isPending ? (
      <>
        <Loader className="mr-2 h-4 w-4 animate-spin" />
        Requesting email...
      </>
    ) : sentRequest ? (
      <>
        <Mail className="mr-2 h-4 w-4" />
        Verification email requested
      </>
    ) : (
      <>
        <Mail className="mr-2 h-4 w-4" />
        Resend verification email
      </>
    )}
  </Button>

  <p className="mt-2 text-xs leading-5 text-muted-foreground">
    You can request another verification email if the first one did not
    arrive. Check your spam or junk folder too.
  </p>
</div>
  );
}