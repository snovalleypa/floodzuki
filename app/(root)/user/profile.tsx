import React, { useMemo, useState } from "react";
import { ErrorBoundaryProps, Redirect, Stack, useRouter } from "expo-router";
import { useGoBack } from "@utils/useGoBack";
import { observer } from "mobx-react-lite";

import { Content, Screen } from "@common-ui/components/Screen";
import { MediumText, RegularText } from "@common-ui/components/Text";
import { ErrorDetails } from "@components/ErrorDetails";
import { Cell, RowOrCell, Separator, Spacer } from "@common-ui/components/Common";
import { Spacing } from "@common-ui/constants/spacing";
import TitleWithBackButton from "@components/TitleWithBackButton";
import { ROUTES } from "app/_layout";
import { Card, CardContent, CardFooter } from "@common-ui/components/Card";
import { Input } from "@common-ui/components/Input";

import { useValidations } from "@utils/useValidations";
import { useStores } from "@models/helpers/useStores";
import { LinkButton, SimpleLinkButton, SolidButton } from "@common-ui/components/Button";
import { Colors } from "@common-ui/constants/colors";
import { If, Ternary } from "@common-ui/components/Conditional";
import ErrorMessage from "@common-ui/components/ErrorMessage";
import SuccessMessage from "@common-ui/components/SuccessMessage";
import { useLocale } from "@common-ui/contexts/LocaleContext";
import { Alert } from "react-native";
import { isMobile } from "@common-ui/utils/responsive";
import PageTitle from "@common-ui/components/PageTitle";

// We use this to wrap each screen with an error boundary
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ErrorDetails {...props} />;
}

const sanitizeInput = (s) => {
  return s
    .replace(/[<&]/gi, "")
    .replace(/(<([^>]+)>)/gi, "")
    .trim();
};

const ProfileScreen = observer(function ProfileScreen() {
  const router = useRouter();

  const { t } = useLocale();
  const { authSessionStore } = useStores();

  const [email, setEmail] = useState(authSessionStore.userEmail);
  const [firstName, setFirstName] = useState(authSessionStore.userFirstName);
  const [lastName, setLastName] = useState(authSessionStore.userLastName);

  const [submitted, setSubmitted] = useState(false);

  const fieldsToValidate = useMemo(
    () => ({ email, firstName, lastName }),
    [email, firstName, lastName]
  );
  const [isFormValid] = useValidations(fieldsToValidate);

  const goBack = useGoBack(ROUTES.About);

  if (!authSessionStore.isLoggedIn) {
    return <Redirect href={ROUTES.Home} />;
  }

  const onEmailChange = (text) => {
    setEmail(sanitizeInput(text));
  };

  const onFirstNameChange = (text) => {
    setFirstName(sanitizeInput(text));
  };

  const onLastNameChange = (text) => {
    setLastName(sanitizeInput(text));
  };

  const submit = async () => {
    if (!isFormValid) {
      return;
    }

    await authSessionStore.updateProfile(t, {
      email,
      firstName,
      lastName,
    });

    setSubmitted(true);
  };

  const onAccountRemove = () => {
    if (isMobile) {
      Alert.alert(
        t("profileScreen.deleteAccount"),
        t("profileScreen.deleteConfirmation"),
        [
          {
            text: t("common.cancel"),
            style: "cancel",
          },
          { text: t("common.delete"), onPress: deleteAccount },
        ],
        { cancelable: false }
      );
    } else {
      const alertText = `${t("profileScreen.deleteAccount")}\n\n${t(
        "profileScreen.deleteConfirmation"
      )}`;
      if (window.confirm(alertText)) {
        deleteAccount();
      }
    }
  };

  const deleteAccount = async () => {
    await authSessionStore.deleteAccount();

    router.push({ pathname: ROUTES.Home });
  };

  const updatePhone = () => {
    router.push({ pathname: ROUTES.UserVerifyPhoneNumber });
  };

  const changePassword = () => {
    router.push({ pathname: ROUTES.UserSetPassword });
  };

  return (
    <Screen>
      <PageTitle name={t("navigation.profileScreen")} />
      <TitleWithBackButton title={t("navigation.profileScreen")} onPress={goBack} />
      <Content maxWidth={Spacing.tabletWidth} scrollable>
        <Card bottom={Spacing.large}>
          <If condition={authSessionStore.hasLoginProvider}>
            <Cell>
              <RegularText align="center">
                {t("profileScreen.linkedToLogin", {
                  loginProvider: authSessionStore.loginProvider,
                })}
              </RegularText>
            </Cell>
          </If>
          <CardContent>
            <RowOrCell bottom={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("newScreen.firstName")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <Ternary condition={authSessionStore.hasLoginProvider}>
                  <RegularText text={firstName || undefined} />
                  <Input
                    value={firstName || ""}
                    placeholder={t("newScreen.firstNamePlaceholder")}
                    onChangeText={onFirstNameChange}
                  />
                </Ternary>
              </Cell>
            </RowOrCell>
            <RowOrCell bottom={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("newScreen.lastName")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <Ternary condition={authSessionStore.hasLoginProvider}>
                  <RegularText text={lastName || undefined} />
                  <Input
                    value={lastName || ""}
                    placeholder={t("newScreen.lastNamePlaceholder")}
                    onChangeText={onLastNameChange}
                  />
                </Ternary>
              </Cell>
            </RowOrCell>
            <RowOrCell bottom={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("newScreen.email")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <Ternary condition={authSessionStore.hasLoginProvider}>
                  <RegularText text={email} />
                  <Input
                    value={email || ""}
                    placeholder={t("newScreen.emailPlaceholder")}
                    onChangeText={onEmailChange}
                    keyboardType="email-address"
                  />
                </Ternary>
              </Cell>
            </RowOrCell>
            <RowOrCell bottom={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("profileScreen.phone")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <RegularText>
                  {authSessionStore.userPhone}
                  <SimpleLinkButton
                    color={Colors.lightBlue}
                    text={
                      authSessionStore.userPhone
                        ? t("profileScreen.updatePhone")
                        : t("profileScreen.enterPhone")
                    }
                    onPress={updatePhone}
                  />
                </RegularText>
              </Cell>
            </RowOrCell>
            <RowOrCell bottom={Spacing.small}>
              <Cell flex={1}>
                <MediumText>{t("newScreen.password")}</MediumText>
              </Cell>
              <Cell flex={5}>
                <RegularText>
                  <SimpleLinkButton
                    color={Colors.lightBlue}
                    text={t("navigation.passwordSetScreen")}
                    onPress={changePassword}
                  />
                </RegularText>
              </Cell>
            </RowOrCell>
            <If condition={authSessionStore.isError}>
              <ErrorMessage errorText={authSessionStore.errorMessage} />
            </If>
            <If condition={submitted && !authSessionStore.isError}>
              <SuccessMessage successText={t("profileScreen.updated")} />
            </If>
          </CardContent>
          <CardFooter>
            <If condition={!authSessionStore.hasLoginProvider}>
              <SolidButton
                disabled={!isFormValid}
                isLoading={authSessionStore.isFetching}
                minWidth={Spacing.extraExtraHuge}
                title={t("profileScreen.update")}
                selfAlign="center"
                onPress={submit}
              />
            </If>
            <LinkButton
              type="danger"
              top={Spacing.medium}
              isLoading={authSessionStore.isFetching}
              minWidth={Spacing.extraExtraHuge}
              title={t("profileScreen.deleteAccount")}
              selfAlign="center"
              onPress={onAccountRemove}
            />
          </CardFooter>
        </Card>
      </Content>
    </Screen>
  );
});

export default ProfileScreen;
