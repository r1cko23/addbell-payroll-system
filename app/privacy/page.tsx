"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { H1, H2, H3, Body, BodySmall } from "@/components/ui/typography";
import { VStack } from "@/components/ui/stack";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";

export default function PrivacyNoticePage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <Card className="shadow-lg">
          <CardHeader className="border-b bg-gradient-to-r from-blue-600 to-blue-700 text-white">
            <div className="flex items-center gap-3">
              <Icon
                name="CheckCircle"
                size={IconSizes.lg}
                className="text-white"
              />
              <div>
                <CardTitle className="text-2xl font-bold text-white">
                  Privacy Notice
                </CardTitle>
                <BodySmall className="text-info/70 mt-1">
                  Add-bell Technical Services, Inc. Project Management & Payroll System
                </BodySmall>
              </div>
            </div>
                <BodySmall className="text-info/70 mt-2">
              Effective Date: December 17, 2025 | Last Updated: December 17,
              2025
            </BodySmall>
          </CardHeader>

          <CardContent className="p-8 space-y-8">
            {/* Introduction */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                1. Introduction
              </H2>
              <Body className="text-foreground leading-relaxed">
                Add-bell Technical Services, Inc. ("Company", "we", "us", or
                "our") respects your privacy and is committed to protecting your
                personal data in accordance with the{" "}
                <strong>
                  Data Privacy Act of 2012 (Republic Act No. 10173)
                </strong>{" "}
                and its Implementing Rules and Regulations ("DPA").
              </Body>
              <Body className="text-foreground leading-relaxed mt-4">
                This Privacy Notice explains how we collect, use, process,
                store, and protect your personal information when you use our
                Construction Project Management & Payroll System and related services.
              </Body>
            </section>

            {/* Personal Information Controller */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                2. Personal Information Controller (PIC)
              </H2>
              <VStack className="gap-2">
                <Body className="text-foreground">
                  <strong>Company Name:</strong> Add-bell Technical Services, Inc.
                </Body>
                <Body className="text-foreground">
                  <strong>Address:</strong> [Addbell Company Address]
                </Body>
                <Body className="text-foreground">
                  <strong>Contact Number:</strong> [Addbell Contact Number]
                </Body>
                <Body className="text-foreground">
                  <strong>Email:</strong> [Addbell Email Address]
                </Body>
              </VStack>
              <div className="mt-4 p-4 bg-info/10 rounded-lg border border-info/30">
                <H3 className="font-semibold mb-2 text-info">
                  Data Protection Officer (DPO)
                </H3>
                <VStack className="gap-1">
                  <BodySmall className="text-foreground">
                    <strong>Name:</strong> [Addbell DPO Name]
                  </BodySmall>
                  <BodySmall className="text-foreground">
                    <strong>Position:</strong> [Addbell DPO Position]
                  </BodySmall>
                  <BodySmall className="text-foreground">
                    <strong>Email:</strong> [Addbell DPO Email]
                  </BodySmall>
                  <BodySmall className="text-foreground">
                    <strong>Contact Number:</strong> [Addbell DPO Contact]
                  </BodySmall>
                  <BodySmall className="text-foreground">
                    <strong>Office Address:</strong> [Addbell Company Address]
                  </BodySmall>
                </VStack>
              </div>
            </section>

            {/* Personal Data We Collect */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                3. Personal Data We Collect
              </H2>

              <H3 className="font-semibold mb-2 text-foreground">
                3.1 Personal Information
              </H3>
              <Body className="text-foreground mb-4">
                We collect the following personal information from employees:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4 mb-6">
                <li>
                  <strong>Identity Information:</strong> Full name, Employee ID,
                  Date of birth, Gender, Profile photograph
                </li>
                <li>
                  <strong>Contact Information:</strong> Residential address,
                  Email address, Contact number
                </li>
                <li>
                  <strong>Employment Information:</strong> Hire date, Position,
                  Job level, Assigned location, Salary rates, Employment status,
                  Project assignments
                </li>
                <li>
                  <strong>Government Identification Numbers:</strong> TIN, SSS
                  number, PhilHealth number, Pag-IBIG number
                </li>
                <li>
                  <strong>Benefits Information:</strong> HMO provider, Leave
                  credits, Offset hours
                </li>
              </ul>

              <H3 className="font-semibold mb-2 text-foreground">
                3.2 Sensitive Personal Information
              </H3>
              <Body className="text-foreground mb-4">
                We also process <strong>sensitive personal information</strong>{" "}
                as defined under the DPA:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4 mb-6">
                <li>
                  <strong>Financial Information:</strong> Salary, Payroll
                  records, Deductions, Payslip information
                </li>
                <li>
                  <strong>Time and Attendance Data:</strong> Clock in/out
                  records, GPS location data, Daily attendance, Overtime and
                  night differential hours, Project-based time entries
                </li>
                <li>
                  <strong>Leave and Time-Off Records:</strong> Leave requests,
                  Approval records, Failure-to-log requests, Overtime requests
                </li>
                <li>
                  <strong>Schedule Information:</strong> Work schedules, Shift
                  assignments
                </li>
                <li>
                  <strong>Project Management Data:</strong> Project assignments,
                  Project time entries, Project costs and expenses, Project progress tracking
                </li>
              </ul>
            </section>

            {/* Purpose of Data Processing */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                4. Purpose of Data Processing
              </H2>
              <Body className="text-foreground mb-4">
                We process your personal data for the following legitimate
                purposes:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
                <li>
                  <strong>Employee Management:</strong> Maintaining employee
                  records, processing employment applications, managing
                  assignments
                </li>
                <li>
                  <strong>Payroll Processing:</strong> Calculating salaries,
                  processing government contributions, generating payslips
                </li>
                <li>
                  <strong>Time and Attendance Management:</strong> Recording
                  work hours, verifying attendance, calculating overtime
                </li>
                <li>
                  <strong>Leave Management:</strong> Processing leave requests,
                  tracking leave credits
                </li>
                <li>
                  <strong>Project Management:</strong> Tracking project progress,
                  managing project costs (material, manpower, machine), assigning employees to projects,
                  monitoring project profitability
                </li>
                <li>
                  <strong>Fund Request Management:</strong> Processing fund requests
                  for materials, subcontractor payments, and project funds through
                  approval workflows
                </li>
                <li>
                  <strong>Compliance and Legal Obligations:</strong> Complying
                  with Philippine labor laws, tax regulations, social security
                  requirements
                </li>
                <li>
                  <strong>System Security:</strong> Authenticating access,
                  monitoring usage, preventing unauthorized access
                </li>
              </ul>
            </section>

            {/* Legal Basis */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                5. Legal Basis for Processing
              </H2>
              <Body className="text-foreground mb-4">
                We process your personal data based on the following legal bases
                under the DPA:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
                <li>
                  <strong>Consent</strong> - You have given your consent to the
                  processing
                </li>
                <li>
                  <strong>Contract</strong> - Processing is necessary for the
                  performance of your employment contract
                </li>
                <li>
                  <strong>Legal Obligation</strong> - Processing is necessary
                  for compliance with legal obligations
                </li>
                <li>
                  <strong>Legitimate Interest</strong> - Processing is necessary
                  for legitimate business interests
                </li>
              </ul>
            </section>

            {/* Data Security */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                6. Data Security Measures
              </H2>
              <Body className="text-foreground mb-4">
                We implement appropriate technical and organizational security
                measures to protect your personal data:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
                <li>Encryption of data in transit and at rest</li>
                <li>Secure authentication mechanisms</li>
                <li>Role-based access control (RBAC) with the following roles tailored to Addbell's organizational structure:
                  <ul className="list-disc list-inside ml-6 mt-2 space-y-1">
                    <li><strong>Upper Management (Admin):</strong> Full system access with executive-level privileges including project management, payroll approval, user management, and system settings</li>
                    <li><strong>Operations Manager (Supervisor/Account Manager):</strong> Project management oversight, employee supervision, first-step approval for most requests, schedule management, and leave/overtime approvals</li>
                    <li><strong>HR:</strong> Human Resources staff with employee management, payroll processing, leave/overtime approvals, and access to employee records</li>
                    <li><strong>Purchasing Officer:</strong> Fund request approval (Purchasing Officer step), procurement management, and supplier/vendor coordination</li>
                    <li><strong>Employee:</strong> Access to own data, project assignments, location-based time tracking, leave requests, and payslip viewing</li>
                  </ul>
                </li>
                <li>Row-level security (RLS) policies</li>
                <li>Regular security updates and patches</li>
                <li>Employee training on data privacy</li>
                <li>Access controls and user permissions tailored to Addbell's organizational structure</li>
              </ul>
            </section>

            {/* Data Retention */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                7. Data Retention
              </H2>
              <Body className="text-foreground mb-4">
                We retain your personal data only for as long as necessary to
                fulfill the purposes outlined in this Privacy Notice, unless a
                longer retention period is required by law:
              </Body>
              <ul className="list-disc list-inside space-y-2 text-foreground ml-4">
                <li>
                  <strong>Active Employee Records:</strong> During employment
                  and for a period after termination as required by law
                </li>
                <li>
                  <strong>Payroll Records:</strong> Minimum 3 years (as required
                  by BIR)
                </li>
                <li>
                  <strong>Time and Attendance Records:</strong> Minimum 3 years
                  (as required by labor laws)
                </li>
                <li>
                  <strong>Leave Records:</strong> Minimum 3 years
                </li>
              </ul>
            </section>

            {/* Data Subject Rights */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                8. Your Rights as a Data Subject
              </H2>
              <Body className="text-foreground mb-4">
                Under the Data Privacy Act, you have the following rights:
              </Body>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to be Informed
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to be informed about data collection and processing
                  </BodySmall>
                </div>
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to Access
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to access and obtain a copy of your personal data
                  </BodySmall>
                </div>
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to Object
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to object to the processing of your personal data
                  </BodySmall>
                </div>
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to Erasure
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to suspend, withdraw, or order blocking/removal of
                    your data
                  </BodySmall>
                </div>
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to Data Portability
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to obtain your data in a structured, machine-readable
                    format
                  </BodySmall>
                </div>
                <div className="p-4 bg-info/10 rounded-lg border border-info/30">
                  <H3 className="font-semibold mb-2 text-info">
                    Right to File Complaint
                  </H3>
                  <BodySmall className="text-foreground">
                    Right to file a complaint with the National Privacy
                    Commission
                  </BodySmall>
                </div>
              </div>
              <div className="mt-4 p-4 bg-info/10 rounded-lg border border-info/30">
                <H3 className="font-semibold mb-2 text-info">
                  How to Exercise Your Rights
                </H3>
                <BodySmall className="text-foreground">
                  To exercise any of these rights, please contact our Data
                  Protection Officer at [Addbell DPO Email] or
                  [Addbell DPO Contact]. We will respond within 30 days as required by
                  law.
                </BodySmall>
              </div>
            </section>

            {/* Contact Information */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                9. Contact Information
              </H2>
              <div className="p-4 bg-muted/60 rounded-lg border border-border">
                <VStack className="gap-2">
                  <Body className="text-foreground">
                    <strong>Data Protection Officer</strong>
                    <br />
                    Add-bell Technical Services, Inc.
                    <br />
                    Name: [Addbell DPO Name]
                    <br />
                    Position: [Addbell DPO Position]
                    <br />
                    Email: [Addbell DPO Email]
                    <br />
                    Contact Number: [Addbell DPO Contact]
                    <br />
                    Office Address: [Addbell Company Address]
                  </Body>
                  <div className="mt-4 pt-4 border-t border-border">
                    <Body className="text-foreground">
                      <strong>National Privacy Commission (NPC)</strong>
                      <br />
                      3rd Floor, J.P. Laurel Building
                      <br />
                      P. Paredes Street, Sampaloc, Manila
                      <br />
                      Website:{" "}
                      <a
                        href="https://privacy.gov.ph"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-info hover:underline"
                      >
                        https://privacy.gov.ph
                      </a>
                      <br />
                      Email: privacy@privacy.gov.ph
                      <br />
                      Hotline: (02) 8234-2228
                    </Body>
                  </div>
                </VStack>
              </div>
            </section>

            {/* Updates */}
            <section>
              <H2 className="text-xl font-semibold mb-4 text-info">
                10. Updates to This Privacy Notice
              </H2>
              <Body className="text-foreground">
                We may update this Privacy Notice from time to time. We will
                notify you of any material changes by posting the updated notice
                on our HRIS system and displaying a notice on the login page.
                The "Last Updated" date at the top indicates when it was last
                revised.
              </Body>
            </section>

            {/* Acknowledgment */}
            <section className="p-6 bg-info/10 rounded-lg border-2 border-info/40">
              <div className="flex items-start gap-3">
                <Icon
                  name="Info"
                  size={IconSizes.md}
                  className="text-info mt-1 flex-shrink-0"
                />
                <div>
                  <H3 className="font-semibold mb-2 text-info">
                    Acknowledgment
                  </H3>
                  <Body className="text-foreground">
                    By using our Construction Project Management & Payroll System, you acknowledge that you have
                    read, understood, and agree to this Privacy Notice and
                    consent to the collection, processing, and use of your
                    personal data as described herein.
                  </Body>
                  <BodySmall className="text-muted-foreground mt-2 italic">
                    This Privacy Notice is compliant with the Data Privacy Act
                    of 2012 (Republic Act No. 10173) and its Implementing Rules
                    and Regulations.
                  </BodySmall>
                </div>
              </div>
            </section>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-muted-foreground">
          <BodySmall>
            © 2025 Add-bell Technical Services, Inc. All rights reserved.
          </BodySmall>
        </div>
      </div>
    </div>
  );
}