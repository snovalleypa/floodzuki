import React, { useEffect, useMemo, useRef, useState } from "react";
import { ErrorBoundaryProps, Stack } from "expo-router";

import { useGoBack } from "@utils/useGoBack";
import { Screen, Content } from "@common-ui/components/Screen";
import { MediumText, RegularText } from "@common-ui/components/Text";
import { ErrorDetails } from "@components/ErrorDetails";
import TitleWithBackButton from "@components/TitleWithBackButton";
import { ROUTES } from "app/_layout";
import { Spacing } from "@common-ui/constants/spacing";
import { Card, CardContent } from "@common-ui/components/Card";
import { Cell, Row, RowOrCell } from "@common-ui/components/Common";
import { Input } from "@common-ui/components/Input";
import { SolidButton } from "@common-ui/components/Button";
import { observer } from "mobx-react-lite";
import { useStores } from "@models/helpers/useStores";
import { If } from "@common-ui/components/Conditional";
import ErrorMessage from "@common-ui/components/ErrorMessage";
import { useValidations } from "@utils/useValidations";
import { useLocale } from "@common-ui/contexts/LocaleContext";
import PageTitle from "@common-ui/components/PageTitle";

// We use this to wrap each screen with an error boundary
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ErrorDetails {...props} />;
}

const PasswordForgotScreen = observer(function PasswordForgotScreen() {
  const { t } = useLocale();
  const { authSessionStore } = useStores();

  const recaptcha = useRef(null);

  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);

  const fieldsToValidate = useMemo(() => ({ email }), [email]);
  const [isValid] = useValidations(fieldsToValidate);

  // Clear any errors when the screen is loaded
  useEffect(() => {
    authSessionStore.clearDataFetching();
  }, []);

  const forgotPassword = async () => {
    await authSessionStore.forgotPassword(t, {
      email,
      captchaToken: "mobile login",
    });

    setEmailSent(true);

    recaptcha.current?.reset();
  };

  const submit = () => {
    if (!isValid) {
      return;
    }

    forgotPassword();
  };

  const goBack = useGoBack(ROUTES.UserLogin);

  const text =
    emailSent && !authSessionStore.isError
      ? t("passwordforgotScreen.emailSent", { email })
      : t("passwordforgotScreen.description");

  console.log("got error?: " + authSessionStore.isError);
  console.log("error text: " + authSessionStore.errorMessage);
  return (
    <Screen>
      <PageTitle name={t("navigation.passwordForgotScreen")} />
      <TitleWithBackButton title={t("navigation.passwordForgotScreen")} onPress={goBack} />
      <Content maxWidth={Spacing.tabletWidth} scrollable>
        <Card bottom={Spacing.large}>
          <CardContent>
            <RegularText lineHeight={Spacing.large}>{text}</RegularText>
            <RowOrCell vertical={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("passwordforgotScreen.email")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <Input
                  value=""
                  placeholder={t("passwordforgotScreen.emailPlaceholder")}
                  onChangeText={setEmail}
                />
              </Cell>
            </RowOrCell>
            <If condition={authSessionStore.isError}>
              <ErrorMessage errorText={authSessionStore.errorMessage} />
            </If>
            <Row align="space-evenly" top={Spacing.small} bottom={Spacing.large}>
              <SolidButton
                isLoading={authSessionStore.isFetching}
                minWidth={Spacing.extraExtraHuge}
                selfAlign="center"
                title={t("passwordforgotScreen.submit")}
                onPress={submit}
              />
            </Row>
          </CardContent>
        </Card>
      </Content>
    </Screen>
  );
});

export default PasswordForgotScreen;
